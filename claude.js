// Claude in MYSELF: a review of a week or a month of the log, written by Claude through the Anthropic API.
// It needs an Anthropic API key (separate from a Claude subscription, and paid per use). The key is kept on
// this phone only, never in GitHub or Google Drive, and the request goes straight from the phone to Anthropic.
import { lsGet, lsSet, lsDel } from './drive.js';

const KEY = 'myself.claude';              // { key, model }
const REPORTS = 'myself.claudeReports';   // { [period id]: { at, model, sig, report, cut } }
const API = 'https://api.anthropic.com/v1/messages';
const API_VERSION = '2026-10-21';
const KEEP = 24;                          // the reports kept on the phone

export const CLAUDE_MODELS = [
  { id: 'claude-sonnet-5-5', name: 'Sonnet 5.5', note: 'recommended' },
  { id: 'claude-opus-5-5', name: 'Opus 5.5', note: 'most thorough, about twice the cost' },
  { id: 'claude-haiku-5-5', name: 'Haiku 5.5', note: 'fastest and cheapest' }
];
export const modelName = (id) => (CLAUDE_MODELS.find((m) => m.id === id) || { name: id }).name;

export function claudeConfig() {
  const c = lsGet(KEY, {}) || {};
  return {
    key: typeof c.key === 'string' ? c.key : '',
    model: CLAUDE_MODELS.some((m) => m.id === c.model) ? c.model : CLAUDE_MODELS[0].id
  };
}
export function saveClaudeConfig(patch) {
  const c = Object.assign(claudeConfig(), patch);
  if (c.key) lsSet(KEY, c); else lsDel(KEY);
}
export function removeClaudeKey() { lsDel(KEY); }

export function savedReport(id) {
  const all = lsGet(REPORTS, {}) || {};
  return all[id] || null;
}
export function saveReport(id, entry) {
  const all = lsGet(REPORTS, {}) || {};
  all[id] = entry;
  Object.keys(all).sort((a, b) => all[b].at - all[a].at).slice(KEEP).forEach((x) => { delete all[x]; });
  lsSet(REPORTS, all);
}

/** Ask Claude once. Resolves to { text, model, stop }; rejects with a message that can be shown as it is. */
export async function askClaude({ system, prompt }) {
  const { key, model } = claudeConfig();
  if (!key) throw new Error('Add your Anthropic API key in Settings first.');
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 180000);
  let resp;
  try {
    resp = await fetch(API, {
      method: 'POST',
      signal: ctrl.signal,
      cache: 'no-store',
      headers: {
        'content-type': 'application/json',
        'x-api-key': key,
        'anthropic-version': API_VERSION,
        // the request comes from this page, not from a server: Anthropic asks pages to say so
        'anthropic-dangerous-direct-browser-access': 'true'
      },
      body: JSON.stringify({ model, max_tokens: 8000, system, messages: [{ role: 'user', content: prompt }] })
    });
  } catch (err) {
    throw new Error(err && err.name === 'AbortError' ? 'Claude took too long to answer. Try again.' : 'Couldn\'t reach Claude. Check your connection and try again.');
  } finally {
    clearTimeout(timer);
  }
  let body = null;
  try { body = await resp.json(); } catch (e) { /* not JSON */ }
  if (!resp.ok) {
    const msg = body && body.error && body.error.message;
    if (resp.status === 401) throw new Error('Anthropic didn\'t accept your API key. Check it in Settings.');
    if (resp.status === 429) throw new Error('Too many requests right now. Try again in a minute.');
    if (resp.status === 529 || resp.status === 503) throw new Error('Claude is busy right now. Try again in a minute.');
    throw new Error(msg ? `Anthropic says: ${msg}` : `Anthropic answered ${resp.status}. Try again.`);
  }
  const text = ((body && body.content) || []).filter((b) => b.type === 'text').map((b) => b.text).join('').trim();
  if (!text) throw new Error(body && body.stop_reason === 'refusal' ? 'Claude didn\'t write a summary for this.' : 'Claude sent back an empty answer. Try again.');
  return { text, model, stop: body.stop_reason };
}

/** Claude's answer as a report: { headline, summary, observations, patterns, conclusions, suggestions }.
 *  If it isn't the JSON asked for, the whole answer becomes the summary. */
export function parseReport(text) {
  let t = String(text || '').trim();
  const fence = t.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (fence) t = fence[1];
  const a = t.indexOf('{');
  const b = t.lastIndexOf('}');
  if (a >= 0 && b > a) {
    try {
      const o = JSON.parse(t.slice(a, b + 1));
      const str = (v) => (typeof v === 'string' ? v.trim() : '');
      const list = (v) => (Array.isArray(v) ? v.map(str).filter(Boolean).slice(0, 8) : []);
      const r = { headline: str(o.headline), summary: str(o.summary), observations: list(o.observations), patterns: list(o.patterns), conclusions: list(o.conclusions), suggestions: list(o.suggestions) };
      if (r.headline || r.summary || r.observations.length) return r;
    } catch (e) { /* not JSON after all */ }
  }
  return { headline: '', summary: String(text || '').trim(), observations: [], patterns: [], conclusions: [], suggestions: [] };
}
