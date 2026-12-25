import os
R=os.path.expanduser('~/aro-worktrees/openrouter/')
def rd(p): return open(R+p).read()
def wr(p,s): open(R+p,'w').write(s)
def sub(s,a,b,n=1):
    assert s.count(a)==n,(s.count(a),a); return s.replace(a,b)
p='src/components/settings/OpenRouterSwitchHint.test.tsx'; s=rd(p)
s=sub(s,"const { view, keys } = vi.hoisted(() => ({","const { view, keys, vault } = vi.hoisted(() => ({\n  vault: {} as Record<string, string | null>,")
s=sub(s,"    hasProviderApiKey: vi.fn(),\n    saveProviderApiKey: vi.fn(),\n","    saveProviderApiKey: vi.fn(),\n    removeProviderApiKey: vi.fn(),\n")
s=sub(s,"  keys.hasProviderApiKey.mockResolvedValue(false);\n  keys.getProviderApiKey.mockResolvedValue('sk-or-v1-old');\n","""  Object.assign(vault, { openai: 'sk-or-v1-old', openrouter: null });
  keys.getProviderApiKey.mockImplementation(async (slot: string) => vault[slot]);
  keys.saveProviderApiKey.mockImplementation(async (slot: string, key: string) => {
    vault[slot] = key;
  });
  keys.removeProviderApiKey.mockImplementation(async (slot: string) => {
    vault[slot] = null;
  });
""")
s=sub(s,"  it('switches only when asked, and keeps model and key'","  it('switches only when asked, keeps the model and moves the key'")
s=sub(s,"    expect(keys.saveProviderApiKey).toHaveBeenCalledWith('openrouter', 'sk-or-v1-old');\n","    expect(vault).toEqual({ openai: null, openrouter: 'sk-or-v1-old' });\n")
i=s.index("  it.each([\n    ['an OpenRouter key exists already'")
s=s[:i]+'''  it('keeps an existing OpenRouter key, but clears the one in the OpenAI slot', async () => {
    vault.openrouter = 'sk-or-v1-new';
    render(<OpenRouterSwitchHint />);
    await switchOver();
    expect(vault).toEqual({ openai: null, openrouter: 'sk-or-v1-new' });
  });

  it('never touches a key of OpenAI', async () => {
    vault.openai = 'sk-proj-x';
    render(<OpenRouterSwitchHint />);
    await switchOver();
    expect(vault).toEqual({ openai: 'sk-proj-x', openrouter: null });
  });

  it.each([
    ['cannot be stored', () => keys.saveProviderApiKey.mockRejectedValue(new Error('full'))],
    ['cannot be read again', () => keys.saveProviderApiKey.mockResolvedValue(undefined)],
    ['cannot be removed', () => keys.removeProviderApiKey.mockRejectedValue(new Error('locked'))],
  ])('changes no setting and says so when the key %s', async (_reason, breakIt) => {
    breakIt();
    render(<OpenRouterSwitchHint />);
    fireEvent.click(screen.getByRole('button', { name: 'openrouter.switch' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('openrouter.switch.failed');
    expect(view.setTempSettings).not.toHaveBeenCalled();
    expect(vault.openai).toBe('sk-or-v1-old');
  });
});
'''
wr(p,s)
p='src/services/providers/openai.test.ts'; s=rd(p)
s=sub(s,"  it('generates content', async () => {","""  it.each([undefined, 'https://api.openai.com/v1'])(
    'never sends a key of OpenRouter to OpenAI (%s)',
    async (baseURL) => {
      getProviderApiKey.mockResolvedValue('sk-or-v1-0123456789abcdef0123');
      const provider = createOpenAIProvider();
      const requests = [
        provider.generateContent({ model: 'gpt-5', prompt: 'x', baseURL }),
        provider.testConnection?.(baseURL),
        provider.listModels?.({ baseURL }),
      ];
      for (const request of requests) {
        await expect(request).rejects.toMatchObject({ code: 'PROVIDER_AUTH' });
      }
      expect(createMock).not.toHaveBeenCalled();
    },
  );

  it('still sends it to the address of OpenRouter', async () => {
    getProviderApiKey.mockResolvedValue('sk-or-v1-0123456789abcdef0123');
    createMock.mockResolvedValueOnce({ choices: [{ message: { content: 'ok' } }] });
    const provider = createOpenAIProvider();
    const request = { model: 'x', prompt: 'x', baseURL: 'https://openrouter.ai/api/v1' };
    expect((await provider.generateContent(request)).text).toBe('ok');
  });

  it('generates content', async () => {""")
wr(p,s)
