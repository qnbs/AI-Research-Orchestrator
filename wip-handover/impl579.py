import os
R=os.path.expanduser('~/aro-worktrees/openrouter/')
def rd(p): return open(R+p).read()
def wr(p,s): open(R+p,'w').write(s)
def sub(s,a,b,n=1):
    assert s.count(a)==n,(s.count(a),a); return s.replace(a,b)
p='src/components/settings/OpenRouterSwitchHint.tsx'; s=rd(p)
s=sub(s,"import React from 'react';","import React, { useState } from 'react';")
s=sub(s,"  getProviderApiKey,\n  hasProviderApiKey,\n  saveProviderApiKey,","  getProviderApiKey,\n  removeProviderApiKey,\n  saveProviderApiKey,")
a=s.index("/** Copies an OpenRouter key"); b=s.index("/** For users of `openai`")
s=s[:a]+'''/**
 * Moves an OpenRouter key out of the OpenAI slot, where it would later be sent to OpenAI.
 * It is only removed there once a key can be read in its own slot.
 */
async function moveKey(): Promise<void> {
  const key = await getProviderApiKey('openai');
  if (!key || !validateApiKeyFormat(key, 'openrouter')) return;
  if (!(await getProviderApiKey('openrouter'))) {
    await saveProviderApiKey('openrouter', key);
    if ((await getProviderApiKey('openrouter')) !== key) throw new Error('Key not readable');
  }
  await removeProviderApiKey('openai');
}

'''+s[b:]
s=sub(s,"  const { t } = useTranslation();\n","  const { t } = useTranslation();\n  const [hasFailed, setHasFailed] = useState(false);\n")
s=sub(s,'''    try {
      await copyKey();
    } catch (error) {
      // The settings then ask for the key as for any new provider.
      safeLogError('Could not copy the OpenRouter key', error);
    }
''','''    setHasFailed(false);
    try {
      await moveKey();
    } catch (error) {
      safeLogError('Could not move the OpenRouter key', error);
      setHasFailed(true);
      return;
    }
''')
s=sub(s,"      <p>{t('openrouter.switch.hint')}</p>\n","      <p>{t('openrouter.switch.hint')}</p>\n      {hasFailed && (\n        <p role=\"alert\" className=\"text-danger\">\n          {t('openrouter.switch.failed')}\n        </p>\n      )}\n")
wr(p,s)
p='src/i18n/openRouterTranslations.ts'; s=rd(p)
s=sub(s,"a stored OpenRouter key is copied.',","a stored OpenRouter key moves to its own place.',\n    'openrouter.switch.failed':\n      'The key could not be moved, so nothing was changed. Try again, or save the key under OpenRouter yourself.',")
s=sub(s,"ein gespeicherter OpenRouter-Schlüssel wird kopiert.',","ein gespeicherter OpenRouter-Schlüssel zieht an seinen eigenen Platz um.',\n    'openrouter.switch.failed':\n      'Der Schlüssel konnte nicht verschoben werden, deshalb wurde nichts geändert. Versuchen Sie es erneut oder speichern Sie den Schlüssel selbst unter OpenRouter.',")
wr(p,s)
p='src/services/providers/openai.ts'; s=rd(p)
s=sub(s,"let clientBaseUrl: string | null = null;\n",'''let clientBaseUrl: string | null = null;

const isOpenAIAddress = (baseURL: string | undefined): boolean =>
  !baseURL || new URL(baseURL).hostname === 'api.openai.com';

/** A key of OpenRouter in this slot belongs to a custom address and must never reach OpenAI. */
function refuseForeignKey(apiKey: string, baseURL: string | undefined): void {
  if (!apiKey.startsWith('sk-or-') || !isOpenAIAddress(baseURL)) return;
  throw new AppError({
    code: 'PROVIDER_AUTH',
    message: 'The stored key belongs to OpenRouter and was not sent to OpenAI.',
    retryable: false,
  });
}
''')
s=sub(s,"  const baseURL = requestBaseURL || undefined;\n","  const baseURL = requestBaseURL || undefined;\n  refuseForeignKey(apiKey, baseURL);\n")
s=sub(s,"const isVendor = !baseURL || new URL(baseURL).hostname === 'api.openai.com';","const isVendor = isOpenAIAddress(baseURL);")
wr(p,s)
