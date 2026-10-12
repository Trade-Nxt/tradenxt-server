/**
 * Server-rendered admin HTML (plain template literals — zero deps, works
 * whether the router runs standalone or mounted, no parent view engine
 * needed). Locked decision: server-rendered, not an SPA.
 *
 * All routes live under the router's mount base + /admin. In standalone
 * dev the router is mounted at /api, so links use /api/admin/*.
 */

import type { RfqQuoteDoc } from '../db/models/RfqQuote.js'
import { formatIstDateTime } from '../services/date.js'

const BASE = '/api/admin'

/** Hidden field carrying the double-submit CSRF token. */
function csrfField(token: string): string {
  return `<input type="hidden" name="_csrf" value="${esc(token)}" />`
}

/** Escape untrusted text for safe HTML interpolation. */
function esc(s: unknown): string {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function inr(n: number): string {
  const [i, d = '00'] = (Math.round(n * 100) / 100).toFixed(2).split('.')
  const neg = i.startsWith('-')
  const digits = neg ? i.slice(1) : i
  const last3 = digits.slice(-3)
  const rest = digits.slice(0, -3)
  const grouped = rest ? rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',') + ',' + last3 : last3
  return `${neg ? '-' : ''}INR ${grouped}.${d}`
}

/**
 * Admin timestamps in IST. toLocaleString with no timeZone follows the
 * process clock, which is UTC on every deployment — the same bug the
 * PDF had before 9f3436c, showing an admin the previous day for any
 * quote raised after 05:30 IST. Shared with the renderer so the queue
 * and the quotation a buyer received never disagree about the date.
 */
const fmtDate = formatIstDateTime

function layout(title: string, body: string): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${esc(title)} · TradeNXT Admin</title>
<style>
  :root { --ink:#111726; --muted:#6b7590; --line:#e3e8f0; --accent:#3d8ee0; --bg:#f6f8fc; --danger:#b42318; --ok:#1f9d6b; }
  * { box-sizing: border-box; }
  body { margin:0; font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif; background:var(--bg); color:var(--ink); }
  a { color: var(--accent); text-decoration: none; }
  .top { display:flex; align-items:center; justify-content:space-between; padding:16px 24px; background:#0d1220; color:#eaf1ff; }
  .top .brand { font-weight:700; font-size:18px; }
  .top a { color:#b9c6e6; font-size:14px; }
  .wrap { max-width: 1100px; margin: 24px auto; padding: 0 24px; }
  .card { background:#fff; border:1px solid var(--line); border-radius:12px; padding:20px; margin-bottom:20px; }
  h1 { font-size:20px; margin:0 0 16px; }
  h2 { font-size:15px; margin:0 0 12px; color:var(--muted); text-transform:uppercase; letter-spacing:.06em; }
  table { width:100%; border-collapse:collapse; font-size:14px; }
  th, td { text-align:left; padding:10px 12px; border-bottom:1px solid var(--line); }
  th { color:var(--muted); font-size:12px; text-transform:uppercase; letter-spacing:.04em; }
  tr:hover td { background:#f9fbfe; }
  .right { text-align:right; }
  .btn { display:inline-block; border:none; border-radius:8px; padding:10px 16px; font-size:14px; font-weight:600; cursor:pointer; }
  .btn-primary { background:var(--accent); color:#fff; }
  .btn-danger { background:var(--danger); color:#fff; }
  .btn-ghost { background:#eef2f9; color:var(--ink); }
  .muted { color:var(--muted); }
  .mono { font-family: ui-monospace, Menlo, Consolas, monospace; }
  .grid2 { display:grid; grid-template-columns:1fr 1fr; gap:8px 24px; font-size:14px; }
  .grid2 .k { color:var(--muted); }
  .total { font-weight:700; font-size:16px; }
  .err { background:#fef2f2; color:var(--danger); border:1px solid #fecdca; border-radius:8px; padding:10px 12px; font-size:14px; margin-bottom:12px; }
  form.inline { display:inline; }
  input, textarea { width:100%; padding:10px 12px; border:1px solid var(--line); border-radius:8px; font:inherit; }
  label { display:block; font-size:13px; font-weight:600; margin:12px 0 6px; }
  iframe { width:100%; height:520px; border:1px solid var(--line); border-radius:8px; }
  .actions { display:flex; gap:12px; margin-top:16px; }
  .login-box { max-width:380px; margin:80px auto; }
</style>
</head>
<body>${body}</body>
</html>`
}

export function renderLogin(opts: { error?: string } = {}): string {
  const err = opts.error ? `<div class="err">${esc(opts.error)}</div>` : ''
  return layout(
    'Sign in',
    `<div class="wrap">
      <div class="card login-box">
        <h1>Admin sign in</h1>
        ${err}
        <form method="post" action="${BASE}/login">
          <label>Email</label>
          <input type="email" name="email" required autofocus />
          <label>Password</label>
          <input type="password" name="password" required />
          <div class="actions">
            <button class="btn btn-primary" type="submit">Sign in</button>
          </div>
        </form>
      </div>
    </div>`
  )
}

export function renderQueue(
  quotes: RfqQuoteDoc[],
  adminEmail: string,
  csrfToken: string
): string {
  const rows = quotes
    .map(
      (q) => `<tr>
      <td class="mono"><a href="${BASE}/quote/${esc(q.quoteRef)}">${esc(q.quoteRef)}</a></td>
      <td>${esc(q.buyer.companyName)}</td>
      <td class="right">${esc(inr(q.grandTotal))}</td>
      <td>${esc(q.zoneId)}</td>
      <td class="muted">${esc(fmtDate(q.createdAt))}</td>
      <td class="right"><a href="${BASE}/quote/${esc(q.quoteRef)}">View →</a></td>
    </tr>`
    )
    .join('')

  const empty = `<tr><td colspan="6" class="muted">No quotes awaiting review.</td></tr>`

  return layout(
    'Review queue',
    `<div class="top">
      <span class="brand">TradeNXT Admin</span>
      <span>${esc(adminEmail)} · <form class="inline" method="post" action="${BASE}/logout">${csrfField(csrfToken)}<button class="btn btn-ghost" type="submit">Log out</button></form></span>
    </div>
    <div class="wrap">
      <div class="card">
        <h1>Held quotes · review queue</h1>
        <table>
          <thead><tr><th>Quote</th><th>Company</th><th class="right">Grand total</th><th>Zone</th><th>Submitted</th><th></th></tr></thead>
          <tbody>${rows || empty}</tbody>
        </table>
      </div>
    </div>`
  )
}

export function renderQuoteDetail(q: RfqQuoteDoc, csrfToken: string): string {
  const lines = q.lines
    .map(
      (l, i) => `<tr>
      <td class="muted">${i + 1}</td>
      <td>${esc(l.name)}<br /><span class="mono muted">${esc(l.itemCode)}</span></td>
      <td class="right">${l.qty} ${esc(l.uom)}</td>
      <td class="right">${esc(inr(l.unitPrice))}</td>
      <td class="right">${(l.gstRate * 100).toFixed(0)}%<br /><span class="muted">${esc(inr(l.gstAmount))}</span></td>
      <td class="right">${esc(inr(l.lineTotal))}</td>
    </tr>`
    )
    .join('')

  return layout(
    `Quote ${q.quoteRef}`,
    `<div class="top">
      <span class="brand">TradeNXT Admin</span>
      <a href="${BASE}/queue">← Back to queue</a>
    </div>
    <div class="wrap">
      <div class="card">
        <h1>Quote <span class="mono">${esc(q.quoteRef)}</span></h1>
        <h2>Buyer</h2>
        <div class="grid2">
          <div class="k">Company</div><div>${esc(q.buyer.companyName)}</div>
          <div class="k">Email</div><div>${esc(q.buyer.email)}</div>
          <div class="k">Mobile</div><div>${esc(q.buyer.mobile)}</div>
          <div class="k">Industry</div><div>${esc(q.buyer.industry)}</div>
          <div class="k">Delivery</div><div>${esc(q.buyer.deliveryState)}, ${esc(q.buyer.deliveryPincode)}</div>
          <div class="k">Zone</div><div>${esc(q.zoneId)}</div>
        </div>
      </div>

      <div class="card">
        <h2>Line items</h2>
        <table>
          <thead><tr><th>#</th><th>Item</th><th class="right">Qty</th><th class="right">Unit</th><th class="right">GST</th><th class="right">Total</th></tr></thead>
          <tbody>${lines}</tbody>
        </table>
        <div style="margin-top:16px; max-width:280px; margin-left:auto;">
          <div class="grid2">
            <div class="k">Subtotal</div><div class="right">${esc(inr(q.subtotal))}</div>
            <div class="k">Total GST</div><div class="right">${esc(inr(q.totalGst))}</div>
            <div class="k total">Grand total</div><div class="right total">${esc(inr(q.grandTotal))}</div>
          </div>
        </div>
      </div>

      <div class="card">
        <h2>Proposal PDF</h2>
        <iframe src="${BASE}/quote/${esc(q.quoteRef)}/pdf" title="Quotation PDF"></iframe>
      </div>

      <div class="card">
        <h2>Decision</h2>
        <div class="muted" style="font-size:13px; margin-bottom:12px;">
          Held reason: above threshold · Submitted ${esc(fmtDate(q.createdAt))}
        </div>
        <div class="actions">
          <form class="inline" method="post" action="${BASE}/quote/${esc(q.quoteRef)}/approve"
                onsubmit="return confirm('Approve and send this quotation to the buyer?');">
            ${csrfField(csrfToken)}
            <button class="btn btn-primary" type="submit">Approve &amp; send</button>
          </form>
        </div>
        <form method="post" action="${BASE}/quote/${esc(q.quoteRef)}/reject" style="margin-top:16px;">
          ${csrfField(csrfToken)}
          <label>Rejection reason (optional)</label>
          <textarea name="reason" rows="3" placeholder="Why is this quote rejected?"></textarea>
          <div class="actions">
            <button class="btn btn-danger" type="submit">Reject</button>
          </div>
        </form>
      </div>
    </div>`
  )
}

export function renderError(message: string): string {
  return layout(
    'Error',
    `<div class="wrap"><div class="card"><h1>Something went wrong</h1><p class="muted">${esc(
      message
    )}</p><p><a href="${BASE}/queue">← Back to queue</a></p></div></div>`
  )
}
