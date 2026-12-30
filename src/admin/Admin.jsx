import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft, ArrowUpRight, Check, ChevronRight, CircleAlert, EyeOff, Flag,
  Inbox, KeyRound, LoaderCircle, LockKeyhole, LogOut, MessageSquareText, MonitorPlay,
  RefreshCw, Search, ShieldCheck, Trash2, X, ZoomIn,
} from 'lucide-react';
import './admin.css';

const categories = [
  ['pending', 'Pending'], ['approved', 'Approved'], ['hidden', 'Hidden'],
  ['rejected', 'Rejected'], ['reports', 'Reports'], ['comments', 'Comments'],
];
const names = Object.fromEntries(categories);
const decisions = {
  approved: ['Approve', 'Players will be able to play this game in the feed.'],
  restore: ['Restore', 'Restoring puts this game back in the public feed. Check the game and any player reports before you restore it.'],
  hidden: ['Hide', 'This removes the game from the feed. You can restore it later.'],
  rejected: ['Reject', 'The game will stay out of the feed. The creator can submit it again.'],
  note: ['Save note', 'The creator can read this note when checking the submission.'],
  resolve: ['Resolve', 'This closes the report without changing the game’s visibility.'],
  restoreComment: ['Restore', 'Players will be able to see this comment again when the game is available.'],
  removeComment: ['Remove', 'This permanently removes the comment. You can’t undo this.'],
};

const dateFormat = new Intl.DateTimeFormat(undefined, {
  month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit',
});

function stamp(value) {
  return <time dateTime={value}>{dateFormat.format(new Date(value))}</time>;
}

// Never send moderator credentials to a submitted site, including via a redirect.
async function adminRequest(key, path = 'queue', method = 'GET', data, options = {}) {
  const controller = options.controller || new AbortController();
  const timeout = options.timeout || (method === 'GET' ? 35000 : 65000);
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const res = await fetch('/api/admin/' + path, {
      method, mode: 'same-origin', redirect: 'error', cache: 'no-store',
      // On WebKit, no-referrer can suppress Origin on same-origin PATCH requests.
      referrerPolicy: 'same-origin', signal: controller.signal,
      headers: {
        Authorization: 'Bearer ' + key,
        ...(data ? { 'Content-Type': 'application/json' } : {}),
      },
      body: data ? JSON.stringify(data) : undefined,
    });
    if (options.cover && res.ok) {
      if (res.headers.get('Content-Type')?.split(';')[0].trim() !== 'image/jpeg') {
        throw new Error('Invalid cover format.');
      }
      return await res.blob();
    }
    if (res.status === 204 && method === 'POST') return { ok: true };
    const result = await res.json().catch(() => null);
    if (!res.ok || !result) {
      const error = new Error(result?.error || 'Could not load the review desk. Please try again.');
      error.status = res.status;
      error.unauthorized = res.status === 401 || res.status === 403;
      error.code = result?.code;
      throw error;
    }
    return result;
  } catch (error) {
    if (error.status) throw error;
    if (method !== 'GET') throw new Error('Could not confirm the change. Close this window and refresh the queue before trying again.');
    throw new Error('Could not reach the review desk. Check your connection and try again.');
  } finally {
    clearTimeout(timer);
  }
}

// Only server-validated, public HTTPS submissions are eligible for a preview.
// Independently check the scheme, credentials and host at the point of use.
function previewURL(raw) {
  try {
    const url = new URL(raw);
    if (url.protocol !== 'https:' || url.username || url.password || url.port === '0' ||

        url.hostname === location.hostname || !/^[a-z0-9.-]+\.[a-z][a-z0-9-]+$/i.test(url.hostname) ||
        /(?:^|\.)(?:localhost|localdomain|local|lan|internal|intranet|home|private|corp|test|example|alt|invalid|onion|arpa|nip\.io|sslip\.io|xip\.io|lvh\.me|localtest\.me|localhost\.direct|vcap\.me)$/i.test(url.hostname)) return null;
    return url;
  } catch { return null; }
}

// Studio games use first-party IDs. Keep the submitted-site preview and any
// URLs from a record out of this path, including on incomplete queue entries.
function generatedEntry(game) {
  return game?.source === 'ai' || /^ai-/.test(game?.id);
}

function validStudioGame(game) {
  return typeof game.id === 'string' && /^ai-[a-f0-9]{24}$/.test(game.id) &&
    game.source === 'ai' && (game.creator === 'Slop AI' ||
      (typeof game.owner === 'string' && /^[a-z0-9_]{3,20}$/.test(game.owner) && game.creator === '@' + game.owner)) &&
    [0, 1, 2].includes(game.cover) && ['tap', 'hold', 'point', 'arrows'].includes(game.input) &&
    (game.url === undefined || game.url === '/games/studio/index.html');
}

function Header({ refresh, busy, signOut }) {
  const exitLabel = 'Sign out';
  return (
    <header className="admin-header">
      <div className="admin-wrap admin-top">
        <a className="admin-brand" href={'/'} aria-label="Slop home"
          rel="noopener noreferrer">
          <img src="/mark.svg" width="36" height="36" alt="" />Slop
        </a>
        <span className="admin-area"><ShieldCheck size={16} /> Moderation</span>
        <div className="admin-tools">
          {refresh && <button type="button" className="admin-tool" onClick={refresh} disabled={!!busy} aria-label="Refresh queue">
              <RefreshCw size={17} className={busy === 'refresh' ? 'admin-spin' : ''} /><span>Refresh</span>
            </button>}
          {signOut ? <button type="button" className="admin-tool admin-exit" onClick={signOut} disabled={!!busy} aria-label={exitLabel}>
              {busy === 'closing' ? <LoaderCircle size={17} className="admin-spin" /> : <LogOut size={17} />}<span>{exitLabel}</span>
            </button>
            : <a className="admin-tool" href="/"><ArrowLeft size={16} /> Back to feed</a>}
        </div>
      </div>
    </header>
  );
}

function Problem({ children }) {
  return <p role="alert" className="admin-problem"><CircleAlert size={17} />{children}</p>;
}

function SignIn({ enter, expired }) {
  const [key, setKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(expired ? 'Your key was not accepted. Sign in again.' : '');
  useEffect(() => {
    const clearKey = () => setKey('');
    window.addEventListener('pagehide', clearKey);
    return () => window.removeEventListener('pagehide', clearKey);
  }, []);

  async function submit(event) {
    event.preventDefault();
    const credential = key.trim();
    if (!credential || busy) return;
    if (/[^\x21-\x7e]/.test(credential)) {
      setError('Check the moderator key for spaces or invalid characters.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const queue = await adminRequest(credential);
      enter({ key: credential, queue });
    } catch (e) {
      setBusy(false);
      setError(e.status === 401 ? 'That key was not accepted. Check it and try again.' : e.message);
    }
  }

  return <>
    <Header />
    <main className="admin-gate">
      <form className="admin-login" onSubmit={submit} autoComplete="off">
        <div className="admin-medallion"><LockKeyhole size={24} /></div>
        <h1>Moderator sign-in</h1>
        <p>Review submissions, game reports and reported comments.</p>
        <label className="admin-label" htmlFor="admin-key">Moderator key</label>
        <div className="admin-input">
          <KeyRound size={17} />
          <input id="admin-key" type="password" autoComplete="off" autoCapitalize="none" spellCheck={false}
            placeholder="Paste your key" required value={key} onChange={e => setKey(e.target.value)} readOnly={busy} />
        </div>
        {error && <Problem>{error}</Problem>}
        <button className="admin-button admin-primary" type="submit" disabled={busy || !key.trim()}>
          {busy ? <><LoaderCircle size={18} className="admin-spin" /> Checking key</> : <>Open queue <ChevronRight size={17} /></>}
        </button>
        <small>Refreshing this page or signing out clears the key.</small>
      </form>
    </main>
  </>;
}

function Modal({ close, locked = false, className = '', children }) {
  const dialog = useRef(null);
  useLayoutEffect(() => {
    const el = dialog.current;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog ref={dialog} className={'admin-modal ' + className} aria-labelledby="admin-modal-title"
      onCancel={e => { e.preventDefault(); if (!locked) close(); }}>
      <button type="button" className="admin-close" aria-label="Close" onClick={close} disabled={locked}><X size={19} /></button>
      {children}
    </dialog>
  );
}

function Preview({ game, close, flagged }) {
  const [load, setLoad] = useState(!flagged);
  const url = !generatedEntry(game) && previewURL(game.url);
  if (!url) return null;
  if (!load) return (
    <Modal close={close}>
      <h2 id="admin-modal-title">Preview a flagged game?</h2>
      <p className="admin-target admin-origin" dir="ltr">{url.origin}</p>
      <p className="admin-copy">This connects to an external site and runs its code in a sandbox. The site can see your IP address. If you suspect a scam or malware, skip the preview and leave the game hidden.</p>
      <div className="admin-actions">
        <button type="button" className="admin-button" onClick={close}>Cancel</button>
        <button type="button" className="admin-button admin-negative" onClick={() => setLoad(true)}>
          <MonitorPlay size={17} /> Load preview
        </button>
      </div>
    </Modal>
  );
  return (
    <Modal close={close} className="admin-preview">
      <h2 id="admin-modal-title">Portrait preview</h2>
      <p className="admin-origin" dir="ltr">{url.origin}</p>
      <iframe title={'Preview of ' + game.title} sandbox="allow-scripts" credentialless referrerPolicy="no-referrer"
        allow="camera 'none'; microphone 'none'; geolocation 'none'; payment 'none'; fullscreen 'none'; display-capture 'none'; clipboard-read 'none'; clipboard-write 'none'"
        src={url.href} />
      <p className="admin-caption">Never sign in, grant permissions or download files. A blank screen can mean the site blocks embedding.</p>
    </Modal>
  );
}

function Confirm({ action, close, commit, busy, error }) {
  const { kind, item, report, game } = action;
  const [verb, explanation] = decisions[kind];
  const [note, setNote] = useState(kind === 'note' ? item.note : '');
  const comment = kind === 'restoreComment' || kind === 'removeComment';
  const generated = !comment && kind !== 'resolve' && generatedEntry(item);
  const hasNote = !generated && kind !== 'resolve' && !comment;
  const destructive = kind === 'rejected' || kind === 'hidden' || kind === 'removeComment';
  return (
    <Modal close={close} locked={!!busy}>
      <form onSubmit={e => { e.preventDefault(); commit(note.trim()); }}>
        <h2 id="admin-modal-title">
          {kind === 'note' ? 'Edit creator note' : kind === 'resolve' ? 'Resolve this report?' :
            verb + (comment ? ' this comment?' : ' this game?')}
        </h2>
        <p className="admin-target"><bdi>{item.title}</bdi></p>
        {comment && <CommentBody comment={item} />}
        {kind === 'resolve' && <p className="admin-confirm-context"><bdi>{item.reason}</bdi> · {stamp(item.createdAt)}</p>}
        {generated && <p className="admin-confirm-context">Generated by Slop AI</p>}
        {!generated && ['approved', 'restore'].includes(kind) &&
          <p className="admin-confirm-context admin-origin" dir="ltr">{previewURL(item.url)?.origin}</p>}
        <p className="admin-copy">{generated && kind === 'rejected'
          ? 'This game will stay out of the feed. You can approve it later from Rejected.'
          : explanation}</p>
        {kind === 'resolve' && game?.status === 'hidden' &&
          <p className="admin-confirm-note">The game stays hidden until you restore it.</p>}
        {report && !['note', 'resolve'].includes(kind) &&
          <p className="admin-confirm-note">The player report will stay open until you resolve it.</p>}
        {hasNote && <>
          <label className="admin-label" htmlFor="admin-note">
            Note to creator <span>{note.length} / 300</span>
          </label>
          <textarea id="admin-note" placeholder="Optional" maxLength={300} rows={4} readOnly={!!busy}
            value={note} onChange={e => setNote(e.target.value)} />
          {kind !== 'note' && item.note && <p className="admin-caption">This replaces the previous note. Leave blank to clear it.</p>}
        </>}
        {error && <Problem>{error}</Problem>}
        <div className="admin-actions">
          <button type="button" className="admin-button" onClick={close} disabled={!!busy}>Cancel</button>
          <button type="submit" disabled={!!busy || (kind === 'note' && note.trim() === item.note)}
            className={'admin-button ' + (destructive ? 'admin-danger' : 'admin-primary')}>
            {busy && <LoaderCircle size={16} className="admin-spin" />}{verb}
          </button>
        </div>
      </form>
    </Modal>
  );
}

// The public cover URL is unavailable for pending and hidden submissions. Fetch
// from the same-origin moderator endpoint, then release the private preview as
// soon as the reviewer switches games, retries, or signs out.
function GameCover({ game, adminKey, signOut }) {
  const [src, setSrc] = useState('');
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    let current = true;
    let objectURL;
    const path = 'submissions/' + encodeURIComponent(game.id) + '/cover';
    adminRequest(adminKey, path, 'GET', undefined, { cover: true, controller })
      .then(blob => {
        if (!current) return;
        objectURL = URL.createObjectURL(blob);
        setSrc(objectURL);
      })
      .catch(error => {
        if (!current) return;
        if (error.unauthorized) signOut(true);
        else setFailed(true);
      });
    return () => {
      current = false;
      controller.abort();
      if (objectURL) URL.revokeObjectURL(objectURL);
    };
  }, [game.id, adminKey, attempt, signOut]);

  if (failed) return (
    <div className="admin-cover-error">
      <Problem>Couldn’t load the submitted cover.</Problem>
      <button type="button" className="admin-note-button" onClick={() => {
        setSrc(''); setFailed(false); setAttempt(n => n + 1);
      }}>Retry cover</button>
    </div>
  );
  return <CoverImage src={src} alt={'Cover submitted for ' + game.title} fail={() => setFailed(true)} />;
}

function CoverImage({ src, alt, fail }) {
  const [expanded, setExpanded] = useState(false);
  const [failed, setFailed] = useState(false);
  if (failed) return null;
  return <>
    <button type="button" className="admin-cover-thumb" aria-label="Enlarge game cover" aria-haspopup="dialog"
      disabled={!src} onClick={() => setExpanded(true)}>
      {src ? <>
        <img src={src} alt="" onError={fail || (() => setFailed(true))} />
        <span><ZoomIn size={15} /></span>
      </> : <LoaderCircle size={18} className="admin-spin" aria-label="Loading cover" />}
    </button>
    {expanded && (
      <Modal className="admin-cover-modal" close={() => setExpanded(false)}>
        <h2 id="admin-modal-title">Game cover</h2>
        <img src={src} alt={alt} />
      </Modal>
    )}
  </>;
}

function StudioSite({ game }) {
  const live = game.status === 'approved';
  return (
    <div className="admin-site">
      <div>
        <strong>AI-generated game</strong>
        <p>{live ? 'Open the live game in a new tab to check how it plays.'
          : 'Gameplay is unavailable while this game is off the feed.'}</p>
      </div>
      {live &&
        <a className="admin-button" href={'/g/' + encodeURIComponent(game.id)}
          target="_blank" rel="noopener noreferrer">
          Open game <ArrowUpRight size={16} />
        </a>}
    </div>
  );
}

function SubmittedSite({ game, url, action }) {
  return <>
    <div className="admin-site">
      <div>
        <strong className="admin-origin" dir="ltr">{url?.origin || 'Invalid game URL'}</strong>
        {game.url.length > 110
          ? <details><summary>Full game URL</summary><p dir="ltr">{game.url}</p></details>
          : <p dir="ltr">{url ? url.href.slice(url.origin.length) : game.url}</p>}
      </div>
      <button type="button" className="admin-button" disabled={!url} onClick={() => action('preview', game)}>
        <MonitorPlay size={17} /> Preview
      </button>
    </div>
    <p className="admin-safety"><CircleAlert size={15} />
      {url ? 'Preview runs external code. Check the domain first. Never sign in, grant permissions or download files.'
        : 'This address cannot be previewed or approved. Ask the creator for a public HTTPS game URL.'}
    </p>
  </>;
}

function GameDetail({ game, report, otherReports, navigate, action, adminKey, signOut }) {
  const generated = generatedEntry(game);
  const studio = generated && validStudioGame(game);
  const url = generated ? null : previewURL(game.url);
  const canPublish = studio || !!url;
  const { status } = game;
  return (
    <article className="admin-detail">
      <div className="admin-game-heading">
        <div>
          <div className="admin-byline">
            <span className={'admin-state admin-' + status}>{names[status]}</span>
            <span>{game.category}</span>
          </div>
          <h2><bdi>{game.title}</bdi></h2>
          <div className="admin-byline">
            <span>{studio ? 'Generated by' : 'By'} <bdi>{game.creator}</bdi></span>
            <span>{!generated && 'Submitted '}{stamp(game.createdAt)}</span>
          </div>
        </div>
        {studio && <CoverImage key={game.id} src={'/games/studio/cover' + game.cover + '.webp'} alt={'Cover for ' + game.title} />}
        {!generated && game.hasCover && <GameCover key={game.id} game={game} adminKey={adminKey} signOut={signOut} />}
      </div>
      {report ? (
        <section className="admin-flag" aria-label="Player report">
          <div className="admin-byline">
            <strong><Flag size={15} /> Player report</strong>
            {stamp(report.createdAt)}
          </div>
          <p><bdi>{report.reason}</bdi></p>
          {report.details && <p><bdi>{report.details}</bdi></p>}
          {otherReports.length > 0 && <div className="admin-related">
            <strong>Other open reports on this game</strong>
            {otherReports.map(item => <button type="button" key={item.id} onClick={() => navigate('reports', item.id)}>
              <bdi>{item.reason}</bdi>{stamp(item.createdAt)}<ChevronRight size={15} />
            </button>)}
          </div>}
          <div className="admin-flag-footer">
            <span>{status === 'hidden'
              ? 'This game is off the feed. Resolving the report keeps it hidden.'
              : status === 'approved' ? 'This game is live. Resolving the report keeps it live.'
              : 'Resolving the report leaves the game out of the feed.'}</span>
            <button className="admin-button" type="button" onClick={() => action('resolve', report)}>
              <Check size={16} /> Resolve report
            </button>
          </div>
        </section>
      ) : status === 'hidden' && <p className="admin-hidden-note">This game stays off the feed until you restore it.</p>}
      {status === 'hidden' &&
        <div className="admin-actions admin-review-controls">
          <span>Game visibility</span>
          <button type="button" className="admin-button admin-negative" onClick={() => action('rejected', game)}>
            <X size={17} /> Reject
          </button>
          <button type="button" className="admin-button admin-primary" disabled={!canPublish} onClick={() => action('restore', game)}>
            <Check size={17} /> Restore
          </button>
        </div>}
      {studio && <StudioSite game={game}  />}
      {generated && !studio && <Problem>Couldn’t verify this generated game. Refresh the queue before publishing it.</Problem>}
      {!generated && <SubmittedSite game={game} url={url} action={action} />}
      <dl className="admin-fields">
        <div><dt>Description</dt><dd>{game.description}</dd></div>
        <div><dt>How to play</dt><dd>{game.controls}</dd></div>
        {!generated && game.contact && <div><dt>Private contact</dt><dd>{game.contact}</dd></div>}
        {status !== 'pending' && <>
          <div><dt>Last updated</dt><dd>{stamp(game.updatedAt)}</dd></div>
          <div><dt>Activity</dt><dd>{game.playCount} {game.playCount === 1 ? 'play' : 'plays'} · {game.likeCount} {game.likeCount === 1 ? 'like' : 'likes'}</dd></div>
          {!generated && <div>
            <dt>Note to creator</dt>
            <dd>
              {game.note || <span className="admin-none">No note</span>}
              <button className="admin-note-button" type="button" onClick={() => action('note', game)}>
                <MessageSquareText size={15} />{game.note ? 'Edit note' : 'Add note'}
              </button>
            </dd>
          </div>}
        </>}
      </dl>
      {status !== 'hidden' && <div className="admin-actions">
        {status === 'pending' && (
          <button type="button" className="admin-button admin-negative" onClick={() => action('rejected', game)}>
            <X size={17} /> Reject
          </button>
        )}
        {status === 'approved' && (
          <button type="button" className="admin-button admin-negative" onClick={() => action('hidden', game)}>
            <EyeOff size={17} /> Hide game
          </button>
        )}
        {status !== 'approved' && (
          <button type="button" className="admin-button admin-primary" disabled={!canPublish} onClick={() => action('approved', game)}>
            <Check size={17} /> Approve
          </button>
        )}
      </div>}
    </article>
  );
}

function ReportDetail({ report, action }) {
  const mix = report.gameId.startsWith('mix-');
  const generated = report.gameId.startsWith('ai-');
  return (
    <article className="admin-detail">
      <div className="admin-byline"><span className="admin-state admin-reports"><Flag size={13} /> Report</span>{stamp(report.createdAt)}</div>
      <h2><bdi>{report.title}</bdi></h2>
      <dl className="admin-fields">
        <div><dt>Reason</dt><dd>{report.reason}</dd></div>
        <div><dt>Player details</dt><dd>{report.details || 'No additional details.'}</dd></div>
        {!generated && <div><dt>Game ID</dt><dd>{report.gameId}</dd></div>}
      </dl>
      {generated ? <Problem>Generated game unavailable. Refresh the queue to check its visibility.</Problem> : <div className="admin-site">
        <div><strong>{mix ? 'Generated game' : 'Bundled game'}</strong><p>Changes to this game require a new build.</p></div>
        <a className="admin-button" href={'/g/' + encodeURIComponent(report.gameId)}
          target="_blank" rel="noopener noreferrer">
          Open game <ArrowUpRight size={16} />
        </a>
      </div>}
      <div className="admin-actions">
        <button className="admin-button admin-primary" type="button" onClick={() => action('resolve', report)}>
          <Check size={17} /> Resolve report
        </button>
      </div>
    </article>
  );
}

function CommentBody({ comment }) {
  return (
    <div className="admin-comment">
      <div className="admin-byline"><strong><bdi>{comment.author}</bdi></strong>{stamp(comment.createdAt)}</div>
      <blockquote dir="auto">{comment.text}</blockquote>
    </div>
  );
}

function CommentDetail({ comment, action }) {
  return (
    <article className="admin-detail">
      <div className="admin-byline">
        <span className="admin-state admin-hidden"><EyeOff size={13} /> Hidden comment</span>
        <span>Reported {stamp(comment.reportedAt)}</span>
      </div>
      <h2><bdi>{comment.title}</bdi></h2>
      <CommentBody comment={comment} />
      <p className="admin-copy">A player reported this comment. It stays hidden until you restore it. Your decision only affects the comment.</p>
      <div className="admin-actions">
        <button type="button" className="admin-button admin-negative" onClick={() => action('removeComment', comment)}>
          <Trash2 size={16} /> Remove comment
        </button>
        <button type="button" className="admin-button admin-primary" onClick={() => action('restoreComment', comment)}>
          <Check size={17} /> Restore comment
        </button>
      </div>
    </article>
  );
}

function Queue({ session, signOut }) {
  const [data, setData] = useState(session.queue);
  const { games, reportsByGame, quarantined, firstFlagged } = useMemo(() => {
    const games = new Map(data.submissions.map(game => [game.id, game]));
    const reportsByGame = new Map();
    const quarantined = new Set();
    for (const report of data.reports) {
      if (!reportsByGame.has(report.gameId)) reportsByGame.set(report.gameId, []);
      reportsByGame.get(report.gameId).push(report);
      if (games.get(report.gameId)?.status === 'hidden') quarantined.add(report.gameId);
    }
    const firstFlagged = data.reports.find(r => quarantined.has(r.gameId));
    return { games, reportsByGame, quarantined, firstFlagged };
  }, [data]);
  const comments = data.comments || [];
  const [category, setCategory] = useState(() => quarantined.size ? 'reports' : comments.length ? 'comments' : 'pending');
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState('');
  const [dialog, setDialog] = useState(null);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [dialogError, setDialogError] = useState('');
  const [showSidebar, setShowSidebar] = useState(() => !window.matchMedia('(max-width: 750px)').matches);
  const heading = useRef(null);
  const backToList = useRef(null);
  const lastRow = useRef(null);

  const reports = category === 'reports';
  const reviewingComments = category === 'comments';
  const items = reviewingComments ? comments : reports ? data.reports : data.submissions.filter(item => item.status === category);
  const flagged = item => quarantined.has(reports ? item.gameId : item.id);
  const needle = query.trim().toLowerCase();
  const results = items.filter(item =>
    [item.title, item.creator, generatedEntry(item) ? 'AI-generated game' : item.url,
      item.reason, item.gameId, item.id, item.author, item.text]
      .some(value => value?.toLowerCase().includes(needle)));
  if (quarantined.size && (reports || category === 'hidden')) {
    results.sort((a, b) => Number(flagged(b)) - Number(flagged(a)));
  }
  const chosen = results.find(item => item.id === selected);
  const active = chosen || results[0];
  const game = reviewingComments ? null : reports ? games.get(active?.gameId) : active;
  const related = reportsByGame.get(game?.id) || [];
  const report = reports ? active : related[0];
  const count = kind => kind === 'comments' ? comments.length :
    kind === 'reports' ? data.reports.length : data.submissions.filter(g => g.status === kind).length;

  // A mobile list has no detail pane, so it shouldn't fetch the first private
  // cover or keep one alive when the reviewer returns to that list.
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 750px)');
    const changed = () => setShowSidebar(!mq.matches);
    mq.addEventListener('change', changed);
    return () => mq.removeEventListener('change', changed);
  }, []);

  useLayoutEffect(() => {
    if (selected && backToList.current?.offsetWidth) {
      backToList.current.focus({ preventScroll: true });
    }
  }, [selected]);

  function returnToList() {
    setSelected('');
    requestAnimationFrame(() => {
      if (lastRow.current?.isConnected) lastRow.current.focus();
      else heading.current?.scrollIntoView({ block: 'nearest' });
    });
  }

  function navigate(next, id = '') {
    lastRow.current = null;
    setCategory(next);
    setSelected(id);
    setQuery('');
    setSuccess('');
    setError('');
    heading.current?.scrollIntoView({ block: 'nearest' });
  }
  function action(kind, item) {
    if (busy) return;
    setDialogError('');
    setDialog({ kind, item, game, report });
  }
  function close() { setDialog(null); }

  function exitReview() { if (!busy) signOut(false); }

  async function refresh() {
    if (busy) return;
    setBusy('refresh');
    setError('');
    setSuccess('');
    try {
      setData(await adminRequest(session.key));
      setSuccess('Queue refreshed.');
    } catch (e) {
      if (e.unauthorized) return signOut(true);
      setError(e.message);
    } finally { setBusy(''); }
  }

  async function commit(note) {
    if (!dialog || busy) return;
    const { kind, item, game, report } = dialog;
    setBusy('saving');
    setDialogError('');
    setSuccess('');
    setError('');
    try {
      const id = encodeURIComponent(item.id);
      if (kind === 'removeComment' || kind === 'restoreComment') {
        const restore = kind === 'restoreComment';
        await adminRequest(session.key, 'comments/' + id + (restore ? '/restore' : '/remove'), 'POST', {});
        setData(prev => ({ ...prev, comments: prev.comments.filter(c => c.id !== item.id) }));
        setSelected('');
        setSuccess(restore ? 'Comment restored.' : 'Comment removed.');
      } else if (kind === 'resolve') {
        await adminRequest(session.key, 'reports/' + id + '/resolve', 'POST', {});
        setData(prev => ({ ...prev, reports: prev.reports.filter(r => r.id !== item.id) }));
        if (game?.status === 'hidden') {
          const next = related.find(other => other.id !== item.id);
          if (next) navigate('reports', next.id);
          else navigate('hidden', game.id);
          setSuccess('Report resolved. The game is still hidden.');
        } else {
          setSelected('');
          setSuccess('Report resolved.');
        }
      } else {
        const status = kind === 'note' ? item.status : kind === 'restore' ? 'approved' : kind;
        const { submission } = await adminRequest(session.key, 'submissions/' + id, 'PATCH',
          { status, note, expectedUpdatedAt: item.updatedAt });
        setData(prev => ({
          ...prev, submissions: prev.submissions.map(s => s.id === item.id ? { ...s, ...submission } : s),
        }));
        if (kind !== 'note' && report) {
          navigate('reports', report.id);
          setSuccess(item.title + ' is now ' + submission.status + '. The report is still open.');
        } else if (kind === 'note') {
          setSuccess('Creator note updated.');
        } else {
          setSelected('');
          setSuccess(item.title + ' is now ' + submission.status + '.');
        }
      }
      close();
      heading.current?.scrollIntoView({ block: 'nearest' });
    } catch (e) {
      if (e.unauthorized) return signOut(true);
      if (e.code === 'STALE_REVIEW' || e.status === 404) {
        close();
        setError(reviewingComments && e.status === 404 ? 'This comment is no longer available. Refresh the queue.' : e.message);
      } else setDialogError(e.message);
    } finally { setBusy(''); }
  }

  return <>
    <Header refresh={refresh} busy={busy} signOut={exitReview}  />
    <main className="admin-wrap admin-desk">
      <h1 ref={heading}>Review queue</h1>
      <nav className="admin-filters" aria-label="Review filters">
        {categories.map(([kind, label]) =>
          <button key={kind} type="button" onClick={() => navigate(kind)} aria-pressed={category === kind}
            className={kind === 'reports' ? 'admin-report-filter' : undefined}>
            {kind === 'reports' && <Flag size={15} />}{kind === 'comments' && <MessageSquareText size={15} />}
            {label} <span className={kind === 'comments' && comments.length ? 'admin-comment-count' : undefined}>{count(kind)}</span>
          </button>)}
      </nav>
      <div className="admin-mobile-filters">
        <select className="admin-select" aria-label="Review filter" onChange={e => navigate(e.target.value)} value={category}>
          {categories.map(([kind, label]) => <option key={kind} value={kind}>{label} ({count(kind)})</option>)}
        </select>
        {!reports && data.reports.length > 0 &&
          <button type="button" className="admin-button" onClick={() => navigate('reports')}>
            <Flag size={16} /> Reports ({data.reports.length})
          </button>}
      </div>
      {!reviewingComments && comments.length > 0 && (
        <button type="button" className="admin-alert admin-comments-alert" onClick={() => navigate('comments')}>
          <MessageSquareText size={16} />
          <span>{comments.length} reported {comments.length === 1 ? 'comment' : 'comments'}</span>
          <strong>Review</strong><ChevronRight size={16} />
        </button>
      )}
      {!reports && category !== 'hidden' && firstFlagged && (
        <button type="button" className="admin-alert" onClick={() => navigate('reports', firstFlagged.id)}>
          <Flag size={16} />
          <span>{quarantined.size} reported {quarantined.size === 1 ? 'game is' : 'games are'} hidden</span>
          <strong>Review</strong><ChevronRight size={16} />
        </button>
      )}
      {error && <Problem>{error}</Problem>}
      {success && <div className="admin-success" role="status"><Check size={16} />{success}</div>}
      {!items.length ? (
        <div className="admin-empty">
          <div className="admin-medallion">{reviewingComments ? <MessageSquareText size={24} /> :
            reports ? <Flag size={24} /> : <Inbox size={25} />}</div>
          <h2>{reviewingComments ? 'No reported comments' : reports ? 'No open reports' :
            category === 'pending' ? 'Queue is clear' : 'No ' + category + ' games'}</h2>
          <p>{reviewingComments ? 'Comments that players report will appear here for review.' :
            reports ? 'Reports from players will appear here.' : category === 'pending' ?
            'New submissions will appear here for review.' : 'Games you mark as ' + category + ' will appear here.'}</p>
          {category === 'pending' && data.reports.length > 0 &&
            <button type="button" className="admin-button" onClick={() => navigate('reports')}><Flag size={16} /> Review reports</button>}
        </div>
      ) : (
        <div className={'admin-columns' + (chosen ? ' admin-viewing' : '')}>
          <aside className="admin-browser" aria-label={reviewingComments ? 'Reported comments' : reports ? 'Reports' : names[category] + ' games'}>
            <div className="admin-input">
              <Search size={17} />
              <input type="search" aria-label="Search queue" autoComplete="off" spellCheck={false}
                placeholder={reviewingComments ? 'Game, author or comment' : reports ? 'Game or reason' : 'Game, creator or URL'} value={query}
                onChange={e => { setQuery(e.target.value); setSelected(''); }} />
            </div>
            <div className="admin-list">
              {!active && <p className="admin-none">No results. Try another search.</p>}
              {results.map(item => (
                <button key={item.id} type="button" className="admin-row" aria-current={active.id === item.id}
                  onClick={event => {
                    lastRow.current = event.currentTarget;
                    setSelected(item.id);
                    setSuccess('');
                    heading.current?.scrollIntoView({ block: 'nearest' });
                  }}>
                  <span>
                    {flagged(item) && <span className="admin-row-alert"><Flag size={13} /> Hidden · Open report</span>}
                    <strong><bdi>{item.title}</bdi></strong>
                    <span><bdi>{reviewingComments ? item.text : reports ? item.reason : item.creator}</bdi></span>
                    {reviewingComments ? stamp(item.reportedAt) : stamp(item.createdAt)}
                  </span>
                  <ChevronRight size={17} />
                </button>
              ))}
            </div>
          </aside>
          {active && (showSidebar || chosen) && <div className="admin-item">
            <button type="button" ref={backToList} className="admin-back" onClick={returnToList}>
              <ArrowLeft size={16} /> Back to list
            </button>
            {reviewingComments ? <CommentDetail comment={active} action={action} /> : game
              ? <GameDetail game={game} report={report} otherReports={related.filter(r => r !== report)}
                  navigate={navigate} action={action} adminKey={session.key} signOut={signOut}  />
              : <ReportDetail report={active} action={action}  />}
          </div>}
        </div>
      )}
    </main>
    {dialog?.kind === 'preview' ? <Preview game={dialog.item} close={close}
      flagged={dialog.item.status === 'hidden' || !!dialog.report} /> :
      dialog && <Confirm action={dialog} busy={busy} close={close} commit={commit} error={dialogError} />}
  </>;
}

function ManualReview() {
  const [session, setSession] = useState(null);
  const [expired, setExpired] = useState(false);
  const signOut = useCallback(invalid => { setSession(null); setExpired(invalid); }, []);
  useEffect(() => {
    const clear = () => setSession(null);
    window.addEventListener('pagehide', clear);
    return () => window.removeEventListener('pagehide', clear);
  }, []);
  return session
    ? <Queue session={session} signOut={signOut} />
    : <SignIn enter={setSession} expired={expired} />;
}

export default function Admin() {
  useLayoutEffect(() => {
    const previousTitle = document.title;
    document.title = 'Moderation · Slop';
    return () => { document.title = previousTitle; };
  }, []);
  return <div className="admin-root"><ManualReview /></div>;
}
