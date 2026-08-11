import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import Home from '../pages/index';

function chatResponse(body, { ok = true } = {}) {
  return { ok, json: jest.fn().mockResolvedValue(body) };
}

function sendButton() {
  return document.querySelector('[class*="sendBtn"]');
}

function modal() {
  return document.querySelector('[class*="modal"]');
}

async function openModal(user) {
  const openers = screen.getAllByRole('button', { name: /add (your first )?source/i });
  await user.click(openers[0]);
}

async function addSource(user, { title = '', text = 'Whales are large marine mammals.' } = {}) {
  await openModal(user);
  if (title) await user.type(screen.getByPlaceholderText(/^Title/), title);
  await user.type(screen.getByPlaceholderText(/Paste your text here/), text);
  await user.click(within(modal()).getByRole('button', { name: 'Add source' }));
}

describe('Home', () => {
  beforeEach(() => {
    window.HTMLElement.prototype.scrollIntoView = jest.fn();
    global.fetch = jest.fn();
  });

  afterEach(() => {
    jest.resetAllMocks();
  });

  it('renders the empty state with a disabled composer', () => {
    render(<Home />);

    expect(screen.getByText(/No sources yet/)).toBeInTheDocument();
    expect(screen.getByText('0 sources')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('Add a source first…')).toBeDisabled();
  });

  describe('sources', () => {
    it('adds a source with the given title and a truncated preview', async () => {
      const user = userEvent.setup();
      render(<Home />);
      const longText = 'a'.repeat(120);

      await addSource(user, { title: 'Chapter 1', text: longText });

      expect(screen.getByText('Chapter 1')).toBeInTheDocument();
      expect(screen.getByText(`${'a'.repeat(80)}…`)).toBeInTheDocument();
      expect(screen.getByText('1 source')).toBeInTheDocument();
      expect(screen.queryByText(/No sources yet/)).not.toBeInTheDocument();
    });

    it('falls back to a numbered title when none is given', async () => {
      const user = userEvent.setup();
      render(<Home />);

      await addSource(user, { text: 'First source text.' });
      await addSource(user, { text: 'Second source text.' });

      expect(screen.getByText('Source 1')).toBeInTheDocument();
      expect(screen.getByText('Source 2')).toBeInTheDocument();
      expect(screen.getByText('2 sources')).toBeInTheDocument();
    });

    it('keeps the confirm button disabled until the text is long enough', async () => {
      const user = userEvent.setup();
      render(<Home />);

      await openModal(user);
      const confirm = within(modal()).getByRole('button', { name: 'Add source' });
      expect(confirm).toBeDisabled();

      await user.type(screen.getByPlaceholderText(/Paste your text here/), 'short');
      expect(confirm).toBeDisabled();

      await user.type(screen.getByPlaceholderText(/Paste your text here/), ' but now long enough');
      expect(confirm).toBeEnabled();
    });

    it('shows a character count for the pasted text', async () => {
      const user = userEvent.setup();
      render(<Home />);

      await openModal(user);
      await user.type(screen.getByPlaceholderText(/Paste your text here/), 'abcde');

      expect(screen.getByText('5 characters')).toBeInTheDocument();
    });

    it('discards modal input when cancelled and clears it on reopen', async () => {
      const user = userEvent.setup();
      render(<Home />);

      await openModal(user);
      await user.type(screen.getByPlaceholderText(/^Title/), 'Draft');
      await user.click(screen.getByRole('button', { name: 'Cancel' }));

      expect(screen.queryByRole('heading', { name: 'Add a source' })).not.toBeInTheDocument();
      expect(screen.getByText(/No sources yet/)).toBeInTheDocument();

      await openModal(user);
      expect(screen.getByPlaceholderText(/^Title/)).toHaveValue('');
    });

    it('closes the modal when the overlay is clicked but not the modal itself', async () => {
      const user = userEvent.setup();
      render(<Home />);

      await openModal(user);
      await user.click(modal());
      expect(screen.getByRole('heading', { name: 'Add a source' })).toBeInTheDocument();

      await user.click(document.querySelector('[class*="overlay"]'));
      expect(screen.queryByRole('heading', { name: 'Add a source' })).not.toBeInTheDocument();
    });

    it('closes the modal via the close button', async () => {
      const user = userEvent.setup();
      render(<Home />);

      await openModal(user);
      await user.click(screen.getByRole('button', { name: 'Close' }));

      expect(screen.queryByRole('heading', { name: 'Add a source' })).not.toBeInTheDocument();
    });

    it('deletes a source and re-disables the composer', async () => {
      const user = userEvent.setup();
      render(<Home />);

      await addSource(user, { title: 'Chapter 1' });
      await user.click(screen.getByRole('button', { name: 'Remove source' }));

      expect(screen.queryByText('Chapter 1')).not.toBeInTheDocument();
      expect(screen.getByText(/No sources yet/)).toBeInTheDocument();
      expect(screen.getByPlaceholderText('Add a source first…')).toBeDisabled();
    });
  });

  describe('chat', () => {
    it('sends the message with sources and renders the reply', async () => {
      const user = userEvent.setup();
      global.fetch.mockResolvedValue(chatResponse({ reply: 'Whales are mammals.' }));
      render(<Home />);
      await addSource(user, { title: 'Chapter 1', text: 'Whales are large marine mammals.' });

      await user.type(screen.getByPlaceholderText(/Ask anything/), 'What are whales?');
      await user.click(sendButton());

      await waitFor(() => expect(screen.getByText('Whales are mammals.')).toBeInTheDocument());
      expect(screen.getByText('What are whales?')).toBeInTheDocument();
      expect(screen.getByPlaceholderText(/Ask anything/)).toHaveValue('');

      const [url, init] = global.fetch.mock.calls[0];
      expect(url).toBe('/api/chat');
      const payload = JSON.parse(init.body);
      expect(payload.messages).toEqual([{ role: 'user', content: 'What are whales?' }]);
      expect(payload.sources).toEqual([
        expect.objectContaining({ title: 'Chapter 1', text: 'Whales are large marine mammals.' }),
      ]);
    });

    it('sends on Enter but inserts a newline on Shift+Enter', async () => {
      const user = userEvent.setup();
      global.fetch.mockResolvedValue(chatResponse({ reply: 'Answer.' }));
      render(<Home />);
      await addSource(user);

      const box = screen.getByPlaceholderText(/Ask anything/);
      await user.type(box, 'line one{Shift>}{Enter}{/Shift}line two');
      expect(box).toHaveValue('line one\nline two');
      expect(global.fetch).not.toHaveBeenCalled();

      await user.type(box, '{Enter}');
      await waitFor(() => expect(global.fetch).toHaveBeenCalledTimes(1));
      expect(JSON.parse(global.fetch.mock.calls[0][1].body).messages[0].content).toBe(
        'line one\nline two'
      );
    });

    it('ignores whitespace-only input', async () => {
      const user = userEvent.setup();
      render(<Home />);
      await addSource(user);

      await user.type(screen.getByPlaceholderText(/Ask anything/), '   {Enter}');

      expect(global.fetch).not.toHaveBeenCalled();
      expect(sendButton()).toBeDisabled();
    });

    it('highlights sources cited by title or by source number', async () => {
      const user = userEvent.setup();
      global.fetch.mockResolvedValue(
        chatResponse({ reply: 'According to chapter 1 and Source 2, yes.' })
      );
      render(<Home />);
      await addSource(user, { title: 'Chapter 1', text: 'Whales are mammals.' });
      await addSource(user, { title: 'Notes', text: 'Meeting was on Monday.' });

      await user.type(screen.getByPlaceholderText(/Ask anything/), 'Are whales mammals?{Enter}');

      await waitFor(() =>
        expect(screen.getByText(/According to chapter 1/)).toBeInTheDocument()
      );
      const cards = document.querySelectorAll('[class*="sourceCard"]');
      expect(cards[0].className).toMatch(/activeCard/);
      expect(cards[1].className).toMatch(/activeCard/);
    });

    it('does not highlight sources that are not cited', async () => {
      const user = userEvent.setup();
      global.fetch.mockResolvedValue(chatResponse({ reply: 'I could not find that.' }));
      render(<Home />);
      await addSource(user, { title: 'Chapter 1', text: 'Whales are mammals.' });

      await user.type(screen.getByPlaceholderText(/Ask anything/), 'Anything?{Enter}');

      await waitFor(() => expect(screen.getByText('I could not find that.')).toBeInTheDocument());
      expect(document.querySelector('[class*="sourceCard"]').className).not.toMatch(/activeCard/);
    });

    it('renders the api error message when the request fails server-side', async () => {
      const user = userEvent.setup();
      global.fetch.mockResolvedValue(chatResponse({ error: 'rate limited' }, { ok: false }));
      render(<Home />);
      await addSource(user);

      await user.type(screen.getByPlaceholderText(/Ask anything/), 'hi{Enter}');

      await waitFor(() => expect(screen.getByText('rate limited')).toBeInTheDocument());
    });

    it('falls back to a generic message when the response is empty', async () => {
      const user = userEvent.setup();
      global.fetch.mockResolvedValue(chatResponse({}));
      render(<Home />);
      await addSource(user);

      await user.type(screen.getByPlaceholderText(/Ask anything/), 'hi{Enter}');

      await waitFor(() => expect(screen.getByText('Something went wrong.')).toBeInTheDocument());
    });

    it('shows a network error message when fetch rejects', async () => {
      const user = userEvent.setup();
      global.fetch.mockRejectedValue(new Error('offline'));
      render(<Home />);
      await addSource(user);

      await user.type(screen.getByPlaceholderText(/Ask anything/), 'hi{Enter}');

      await waitFor(() =>
        expect(screen.getByText('Network error. Please try again.')).toBeInTheDocument()
      );
    });

    it('disables sending while a reply is pending', async () => {
      const user = userEvent.setup();
      let resolveFetch;
      global.fetch.mockReturnValue(new Promise(resolve => { resolveFetch = resolve; }));
      render(<Home />);
      await addSource(user);

      await user.type(screen.getByPlaceholderText(/Ask anything/), 'hi{Enter}');
      await waitFor(() => expect(global.fetch).toHaveBeenCalledTimes(1));
      expect(sendButton()).toBeDisabled();

      await user.type(screen.getByPlaceholderText(/Ask anything/), 'again{Enter}');
      expect(global.fetch).toHaveBeenCalledTimes(1);

      resolveFetch(chatResponse({ reply: 'done' }));
      await waitFor(() => expect(screen.getByText('done')).toBeInTheDocument());
    });

    it('sends the whole conversation history on the second message', async () => {
      const user = userEvent.setup();
      global.fetch
        .mockResolvedValueOnce(chatResponse({ reply: 'first reply' }))
        .mockResolvedValueOnce(chatResponse({ reply: 'second reply' }));
      render(<Home />);
      await addSource(user);

      await user.type(screen.getByPlaceholderText(/Ask anything/), 'one{Enter}');
      await waitFor(() => expect(screen.getByText('first reply')).toBeInTheDocument());
      await user.type(screen.getByPlaceholderText(/Ask anything/), 'two{Enter}');
      await waitFor(() => expect(screen.getByText('second reply')).toBeInTheDocument());

      expect(JSON.parse(global.fetch.mock.calls[1][1].body).messages).toEqual([
        { role: 'user', content: 'one' },
        { role: 'assistant', content: 'first reply' },
        { role: 'user', content: 'two' },
      ]);
    });

    it('warns when every source is removed after chatting', async () => {
      const user = userEvent.setup();
      global.fetch.mockResolvedValue(chatResponse({ reply: 'reply' }));
      render(<Home />);
      await addSource(user, { title: 'Chapter 1' });

      await user.type(screen.getByPlaceholderText(/Ask anything/), 'hi{Enter}');
      await waitFor(() => expect(screen.getByText('reply')).toBeInTheDocument());
      await user.click(screen.getByRole('button', { name: 'Remove source' }));

      expect(screen.getByText(/Add at least one source before chatting/)).toBeInTheDocument();
    });
  });

  describe('assistant message formatting', () => {
    it('splits paragraphs and renders bold and inline code', async () => {
      const user = userEvent.setup();
      global.fetch.mockResolvedValue(
        chatResponse({ reply: 'First **bold** para.\n\nSecond `code` para.' })
      );
      render(<Home />);
      await addSource(user);

      await user.type(screen.getByPlaceholderText(/Ask anything/), 'hi{Enter}');

      await waitFor(() => expect(screen.getByText('bold').tagName).toBe('STRONG'));
      expect(screen.getByText('code').tagName).toBe('CODE');
      expect(screen.getByText(/Second/).textContent).toBe('Second code para.');
    });

    it('drops empty paragraphs', async () => {
      const user = userEvent.setup();
      global.fetch.mockResolvedValue(chatResponse({ reply: 'one\n\n\n\ntwo' }));
      render(<Home />);
      await addSource(user);

      await user.type(screen.getByPlaceholderText(/Ask anything/), 'hi{Enter}');

      await waitFor(() => expect(screen.getByText('one')).toBeInTheDocument());
      const bubble = screen.getByText('one').parentElement;
      expect(bubble.querySelectorAll('p')).toHaveLength(2);
    });
  });
});
