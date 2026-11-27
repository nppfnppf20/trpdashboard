import { authFetch } from '$lib/api/client.js';

export async function generateCustomDraft({ prompt, provider, use_house_style }) {
  const res = await authFetch('/api/draft-create/generate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt, provider, use_house_style })
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to generate document');
  }
  return res.json();
}

/**
 * One turn of the Create card conversation.
 * @param {number|string} projectId
 * @param {{
 *   messages: {role: 'user'|'assistant', content: string}[],
 *   sources?: object,            // same shape as Project Chat's sources
 *   docTypeId?: number|null,
 *   documentHtml?: string,       // the document as it is now
 *   selection?: {quoted_text: string, block_ids?: number[]}|null,
 *   imports?: {title: string, prompt: string}[],  // prompts that produced text imported into the document
 *   useHouseStyle?: boolean,
 * }} opts
 * @returns {Promise<{reply: string, mode: 'full'|'edits'|'none', html: string|null, edits: Array|null, context_chars: number}>}
 *   mode 'edits' -> apply with applyAiEditResult(html, { edits }, paragraphIds) from $lib/utils/documentEdits.js
 *   mode 'full'  -> html is the complete document
 */
export async function sendCreateChat(projectId, { messages, sources = {}, docTypeId = null, documentHtml = '', selection = null, imports = [], useHouseStyle = true, mode = 'edit', onEvent = null }) {
  const res = await authFetch(`/api/draft-create/projects/${projectId}/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      messages,
      sources,
      doc_type_id: docTypeId,
      document_html: documentHtml,
      selection,
      imports,
      use_house_style: useHouseStyle,
      mode,
      stream: !!onEvent,
    }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to get a response');
  }
  if (!onEvent) return res.json();

  // Streamed: server-sent events. onEvent receives each event as it arrives:
  //   {type:'call'}                 a model call has started (clear any text shown from an earlier one)
  //   {type:'delta', text}          a piece of the reply
  //   {type:'progress', chars}      the document or edits are being written (characters so far)
  //   {type:'status', text}         e.g. a retry
  // and the promise resolves with the final result (the same object the non-streamed call returns).
  if (!res.body) throw new Error('The answer could not be streamed. Please try again.');
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let done = null;

  const handle = (frame) => {
    const line = frame.split('\n').find(l => l.startsWith('data:'));
    if (!line) return;
    const event = JSON.parse(line.slice(5));
    if (event.type === 'done') done = event;
    else if (event.type === 'error') throw new Error(event.message || 'Failed to get a response');
    else onEvent(event);
  };

  while (true) {
    const { value, done: finished } = await reader.read();
    if (finished) break;
    buffer += decoder.decode(value, { stream: true });
    const frames = buffer.split('\n\n');
    buffer = frames.pop() ?? ''; // the last piece may be an incomplete frame
    frames.forEach(handle);
  }
  if (buffer.trim()) handle(buffer);

  if (!done) throw new Error('The response was interrupted. Please try again.');
  return done;
}
