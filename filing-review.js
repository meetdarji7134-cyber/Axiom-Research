const filingReviewQueue = [];
const filingQueueLimit = 4;
let filingScopeReady = false;
let filingReviewPending = false;
let filingQueueRunning = false;

function filingReviewPacket() {
  return {
    ticker, query, refs: hits.slice(0, 6).map(hit => [hit.d.form, hit.i]),
    filing_type: el('doc').value, filed_by: el('cut').value,
  };
}

function updateFilingReviewControls() {
  const busy = filingReviewPending || filingQueueRunning;
  const canQueue = local && filingScopeReady;
  const key = canQueue ? JSON.stringify(filingReviewPacket()) : '';
  const queueButton = el('queue-filing-review');
  queueButton.hidden = !canQueue;
  queueButton.disabled = busy || !canQueue || filingReviewQueue.length >= filingQueueLimit ||
    filingReviewQueue.some(item => JSON.stringify(item) === key);
  el('generate').disabled = busy || !filingScopeReady;
  el('review-secondary').disabled = busy || !filingScopeReady;
  el('run-queued-reviews').disabled = busy || !filingReviewQueue.length;
  for (const button of el('filing-review-queue-list').querySelectorAll('button')) button.disabled = busy;
}

function clearSecondFilingReview() {
  el('filing-review-secondary').hidden = true;
  el('reply-secondary').textContent = '';
}

async function selectFilingQuestions(secondary = false) {
  if (!filingScopeReady || filingReviewPending || filingQueueRunning) return;
  const run = serial;
  const reply = el(secondary ? 'reply-secondary' : 'reply');
  if (!secondary) clearSecondFilingReview();
  filingReviewPending = true;
  updateFilingReviewControls();
  reply.textContent = 'Reading the passages…';
  try {
    const response = await fetch('/draft', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({...filingReviewPacket(), reviewer: secondary ? 'second' : 'primary'}),
    });
    const result = await response.json();
    if (run !== serial) return;
    reply.textContent = result.draft || result.error || 'The local reviewer did not return a result.';
    if (!secondary) {
      if (typeof result.primary_model === 'string') {
        el('filing-primary-heading').textContent = `Primary review · ${result.primary_model}`;
      }
      el('filing-review-secondary').hidden = !result.second_reviewer;
    }
  } catch {
    if (run === serial) reply.textContent = 'The local Axiom service could not finish the review. Check the launcher and retry.';
  } finally {
    filingReviewPending = false;
    updateFilingReviewControls();
  }
}

function filingReviewLabel(packet) {
  return `${packet.ticker} · ${packet.filing_type || 'All forms'} · filed through ${packet.filed_by}`;
}

function drawFilingReviewQueue() {
  const list = el('filing-review-queue-list');
  list.replaceChildren();
  for (const [index, packet] of filingReviewQueue.entries()) {
    const row = document.createElement('li');
    const label = document.createElement('div');
    const title = document.createElement('strong');
    title.textContent = filingReviewLabel(packet);
    const question = document.createElement('p');
    question.textContent = packet.query;
    label.append(title, question);
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.textContent = 'Remove';
    remove.setAttribute('aria-label', `Remove ${packet.ticker} review ${index + 1}`);
    remove.onclick = () => {
      if (filingQueueRunning || filingReviewPending) return;
      filingReviewQueue.splice(index, 1);
      drawFilingReviewQueue();
      const next = list.querySelectorAll('button')[Math.min(index, filingReviewQueue.length - 1)];
      (next || el('queue-filing-review')).focus();
    };
    row.append(label, remove);
    list.append(row);
  }
  const count = filingReviewQueue.length;
  el('filing-review-queue').hidden = !count;
  el('filing-review-results').replaceChildren();
  el('filing-review-queue-status').textContent = `${count} of ${filingQueueLimit} queued`;
  updateFilingReviewControls();
}

function renderFilingReviewResults(items, results) {
  const container = el('filing-review-results');
  for (const [index, result] of results.entries()) {
    const article = document.createElement('article');
    const title = document.createElement('h3');
    title.textContent = filingReviewLabel(items[index]);
    const question = document.createElement('p');
    question.textContent = result.query;
    const grid = document.createElement('div');
    grid.className = 'filing-review-columns';
    for (const [key, heading] of [['primary', 'Primary review · Ollama'], ['secondary', 'Second review · Neutrino-2']]) {
      const panel = document.createElement('div');
      panel.dataset.review = key;
      const caption = document.createElement('h4');
      caption.textContent = heading;
      const text = document.createElement('pre');
      text.textContent = result[key];
      panel.append(caption, text);
      grid.append(panel);
    }
    article.append(title, question, grid);
    container.append(article);
  }
}

async function runFilingReviewQueue() {
  if (!filingReviewQueue.length || filingQueueRunning || filingReviewPending) return;
  const items = filingReviewQueue.slice();
  const status = el('filing-review-queue-status');
  filingQueueRunning = true;
  updateFilingReviewControls();
  el('filing-review-results').replaceChildren();
  status.textContent = `Running ${items.length} ${items.length === 1 ? 'review' : 'reviews'} with Ollama, then Neutrino-2…`;
  try {
    const response = await fetch('/draft', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({op: 'batch', items}),
    });
    const {error, results} = await response.json();
    if (error) {
      status.textContent = error;
      return;
    }
    if (!response.ok || !Array.isArray(results) || results.length !== items.length ||
        results.some((result, index) => result?.ticker !== items[index].ticker || result.query !== items[index].query ||
          typeof result.primary !== 'string' || typeof result.secondary !== 'string')) {
      throw new Error('Invalid review response');
    }
    renderFilingReviewResults(items, results);
    status.textContent = `${results.length} ${results.length === 1 ? 'review' : 'reviews'} complete`;
  } catch {
    status.textContent = 'The local service could not finish the queue. Check the launcher and retry.';
  } finally {
    filingQueueRunning = false;
    updateFilingReviewControls();
  }
}

el('generate').onclick = () => selectFilingQuestions();
el('review-secondary').onclick = () => selectFilingQuestions(true);
el('queue-filing-review').onclick = () => {
  const button = el('queue-filing-review');
  if (button.disabled || button.hidden) return;
  filingReviewQueue.push(filingReviewPacket());
  drawFilingReviewQueue();
};
el('run-queued-reviews').onclick = runFilingReviewQueue;
