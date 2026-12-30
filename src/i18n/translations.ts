import { helpTranslations } from './helpTranslations';
import { journalTranslations } from './journalTranslations';
import { chromeTranslations } from './chromeTranslations';
import { modalTranslations } from './modalTranslations';
import { commandPaletteTranslations } from './commandPaletteTranslations';
import { inputFormTranslations } from './inputFormTranslations';
import { researchViewTranslations } from './researchViewTranslations';
import { reportTranslations } from './reportTranslations';
import { settingsTranslations } from './settingsTranslations';
import { debuggerTranslations } from './debuggerTranslations';
import { authorTranslations } from './authorTranslations';
import { collectionTranslations } from './collectionTranslations';
import { kbChromeTranslations } from './kbChromeTranslations';
import { dashboardTranslations } from './dashboardTranslations';
import { openRouterTranslations } from './openRouterTranslations';
import { orchestratorTranslations } from './orchestratorTranslations';
import { onboardingTranslations } from './onboardingTranslations';
import { journeyTranslations } from './journeyTranslations';

export const translations = {
  en: {
    'app.name': 'AI Research Orchestrator',
    'nav.home': 'Home',
    'nav.research': 'Quick research',
    'nav.orchestrator': 'Literature review',
    'nav.authors': 'Author Hub',
    'nav.journals': 'Journal Hub',
    'nav.knowledgeBase': 'Knowledge Base',
    'nav.dashboard': 'Dashboard',
    'nav.history': 'History',
    'nav.settings': 'Settings',
    'nav.help': 'Help & Docs',
    'nav.search_placeholder': 'Search...',
    'nav.quick_add': 'Quick Add',
    ...journeyTranslations.en,
    'settings.title': 'Settings',
    'settings.subtitle': 'Customize your research environment.',
    'settings.general': 'General',
    'settings.ai': 'AI Configuration',
    'settings.appearance': 'Appearance',
    'settings.appearance.density': 'UI Density',
    'settings.language': 'Language',
    'settings.language.desc': 'Select the language for the application interface.',
    'settings.theme': 'Theme',

    'settings.theme.light': 'Light',
    'settings.theme.dark': 'Dark',
    'settings.theme.matrix': 'Matrix',
    'settings.theme.light_aria': 'Switch to Light Theme',
    'settings.theme.dark_aria': 'Switch to Dark Theme',
    'settings.theme.matrix_aria': 'Switch to Matrix Theme',
    'settings.font.label': 'Application Font',
    'settings.font.figtree': 'System Sans (Default)',
    'settings.font.sora': 'System Display (UI)',
    'settings.font.editorial_serif': 'Editorial Serif (Local)',
    'settings.font.ibm_plex': 'System Sans (Legacy IBM Plex)',
    'settings.font.jetbrains': 'System Monospace',
    'settings.font.legacy_inter': 'System Sans (Legacy Inter)',
    'settings.autosave.on': 'Changes apply immediately and are saved on this device.',
    'settings.autosave.held':
      'Some input is not applied yet. Complete or correct it, or discard it.',
    'settings.autosave.failed': 'Saving failed. Changes apply now but may be lost on reload.',
    'settings.autosave.discard': 'Discard unapplied input',
    'settings.error.form_defaults':
      'Scan 10–200 and synthesize 1–20 articles; synthesize cannot exceed scan.',
    'settings.error.model_required': 'Enter a model name.',
    'settings.error.endpoint_not_approved':
      'Approve the custom API endpoint so that it takes effect.',
    // ── Themes ──
    'theme.cyber_dark': 'Cyber-Dark',
    'theme.neon_light': 'Neon-Light',
    'theme.matrix_green': 'Matrix-Green',
    'theme.switch_to': 'Switch Theme',
    // ── arXiv ──
    'arxiv.source': 'arXiv preprint',
    'arxiv.categories': 'Categories',
    'arxiv.pdf': 'View PDF',
    // ── Checkpoints / resume ──
    'checkpoint.resume.title': 'Interrupted research',
    'checkpoint.resume.desc':
      'A previous run stopped early. Restore the partial report or re-run from the start.',
    'checkpoint.restore': 'Restore partial',
    'checkpoint.rerun': 'Re-run from start',
    'checkpoint.discard': 'Discard',
    'checkpoint.reason.abort': 'aborted',
    'checkpoint.reason.error': 'error',
    'checkpoint.reason.manual': 'saved',
    'checkpoint.articles': 'articles',
    'checkpoint.has_synthesis': 'has synthesis',
    'checkpoint.restored': 'Partial report restored. Re-run if you need a complete synthesis.',
    'checkpoint.discarded': 'Checkpoint discarded.',
    // ── Cost estimator ──
    'settings.cost.title': 'Estimated run cost',
    'settings.cost.desc':
      'Approximate vendor API usage for one literature-review run with your current provider, model, and defaults. Not a billing guarantee.',
    'settings.cost.estimate': 'Est. USD',
    'settings.cost.provider': 'Provider',
    'settings.cost.tier': 'Price per 1M tokens (input / output)',
    'settings.cost.input_tokens': 'Est. input tokens',
    'settings.cost.output_tokens': 'Est. output tokens',
    'settings.cost.based_on': 'Based on',
    'settings.cost.scan': 'articles to scan',
    'settings.cost.top_n': 'to synthesize',
    'settings.cost.unknown_pricing': 'Unknown',
    'settings.cost.unknown_pricing_hint':
      'The price of this model or endpoint is not known, so only the tokens are estimated.',
    'settings.cost.warn':
      'This configuration may exceed the soft pre-flight cost warning threshold (~$0.05).',
    'settings.cost.disclaimer':
      "Estimates use the providers' list prices and typical answer lengths. Providers also charge for the thinking of a model, which is not included here.",
    'orchestrator.cost_preflight':
      'Estimated {provider} usage ~$ {usd} ({model}). Approximate pre-flight estimate — not billing.',
    'charts.citations': 'Citations',
    'charts.publications': 'Publications',
    'charts.no_citation_timeline': 'No citation timeline data available.',
    'charts.no_topic_data': 'No topic data available.',
    'charts.no_publication_years': 'No publication years available.',
    'offline.banner':
      'You are offline. The Knowledge Base and heuristic tools on already fetched reports stay usable. New PubMed/Europe PMC retrieval and live-provider calls need a network.',
    'sw.update.available': 'A new version of this app is available.',
    'sw.update.reload': 'Reload',
    'sw.registration.failed':
      'Offline support could not be enabled for this session (reason: {reason}). Live features are unaffected.',
    'sw.registration.dismiss': 'Dismiss',
    'inference.tooltip.live': 'Live {provider} inference — API key present and online.',
    'inference.tooltip.force': 'Heuristic mode forced in Settings — local algorithms only.',
    'inference.tooltip.offline':
      'Heuristic mode — offline; local algorithms keep features working.',
    'inference.tooltip.no_key':
      'Heuristic mode — no API key for the selected provider; local algorithms provide full functionality.',
    'inference.demo.banner':
      'Demo data · Heuristic mode — sample reports seed the Knowledge Base on first launch.',
    'inference.demo.dismiss': 'Clear demo data',
    'settings.cost.heuristic_zero': '$0 · Heuristic mode',
    'settings.inference.title': 'Inference mode',
    'settings.inference.force': 'Force Heuristic Mode',
    'settings.inference.current': 'Current inference mode',
    'settings.inference.forced_preview': 'Heuristic · Forced (preview)',
    'settings.inference.derived': 'Derived from API key + network (Live when both available)',
    'settings.inference.force_desc':
      'Run all AI features with local deterministic algorithms — private, free, and fully offline-capable for already fetched data. A live provider remains the high-fidelity path when a key and network are available and this toggle is off.',
    'inference.badge.live': 'Live · {provider}',
    'inference.badge.force': 'Heuristic · Forced',
    'inference.badge.offline': 'Heuristic · Offline',
    'inference.badge.no_key': 'Heuristic · No API key',
    'inference.badge.heuristic': 'Heuristic mode',
    'apikey.required': 'Please enter an API key.',
    'apikey.invalid': 'Invalid API key format. Please check the key format for your provider.',
    'apikey.saved': 'API key saved securely in this browser.',
    'apikey.save_failed': 'Failed to save the API key.',
    'apikey.removed': 'API key removed.',
    'apikey.remove_failed': 'Failed to remove the API key.',
    'apikey.get_failed': 'Failed to retrieve the API key.',
    'apikey.security.title': 'Security notice',
    'apikey.security.text_start': 'Your API key is',
    'apikey.security.encrypted': 'encrypted',
    'apikey.security.text_end':
      'and stored in this browser only. It is never sent to our servers. Requests go directly from your browser to the AI provider.',
    'apikey.security.recommendation_label': 'Recommendation:',
    'apikey.security.recommendation_text': 'Restrict the key in the',
    'apikey.security.console_link': 'provider console',
    'apikey.security.recommendation_end': 'for additional safety.',
    'apikey.status.configured': '{provider} API key configured',
    'apikey.status.ready': 'Your key is stored securely and ready for AI features.',
    'apikey.status.not_configured': 'No {provider} API key configured',
    'apikey.status.prompt_start': 'Enter your',
    'apikey.status.prompt_link': '{provider} API key',
    'apikey.status.prompt_end': 'to enable AI research features.',
    'apikey.reveal': 'Reveal',
    'apikey.label.update': 'Update {provider} API key',
    'apikey.label.enter': 'Enter {provider} API key',
    'apikey.show': 'Show key',
    'apikey.hide': 'Hide key',
    'apikey.saving': 'Saving...',
    'apikey.save': 'Save',
    'apikey.remove': 'Remove',
    'apikey.ncbi.label': 'Optional NCBI API key',
    'apikey.ncbi.desc':
      'Improves PubMed/NCBI rate limits. Stored encrypted in the same browser vault pattern as the API key, never in general app settings. Get a key at',
    'apikey.ncbi.account_link': 'NCBI Account',
    'apikey.ncbi.configured': 'NCBI API key configured.',
    'apikey.ncbi.not_configured': 'No NCBI API key configured.',
    'apikey.ncbi.placeholder': 'NCBI API key (optional)',
    'apikey.ncbi.show': 'Show NCBI key',
    'apikey.ncbi.hide': 'Hide NCBI key',
    'apikey.ncbi.save': 'Save NCBI key',
    'apikey.ncbi.saved': 'NCBI API key saved securely in this browser.',
    'apikey.ncbi.removed': 'NCBI API key removed.',
    'apikey.ncbi.save_failed': 'Failed to save the NCBI API key.',
    'apikey.ncbi.remove_failed': 'Failed to remove the NCBI API key.',
    'apikey.instructions.title': 'How to get an API key:',
    'apikey.instructions.step1': 'Open',
    'apikey.instructions.step1_link': 'your provider console',
    'apikey.instructions.step2': 'Sign in to your account',
    'apikey.instructions.step3': 'Create or retrieve your API key',
    'apikey.instructions.step4': 'Paste the key here and save',
    'apikey.instructions.cost_note':
      'API usage may incur costs. Monitor usage in your provider dashboard.',
    'apikey.provider.no_key_required': 'No API key required.',
    'apikey.provider.heuristic_desc': 'All AI features run locally with deterministic heuristics.',
    'apikey.provider.local_desc': 'Runs against your local or self-hosted endpoint.',
    'apikey.status.provider_configured': '{provider} API key configured',
    'apikey.status.provider_not_configured': 'No {provider} API key configured',
    'apikey.status.provider_prompt_start': 'Enter your',
    'apikey.status.provider_prompt_end': 'to enable AI research features.',
    'apikey.label.provider_update': 'Update {provider} API key',
    'apikey.label.provider_enter': 'Enter {provider} API key',
    'apikey.instructions.provider_title': 'How to get a {provider} API key:',
    'apikey.instructions.provider_cost_note':
      '{provider} API usage may incur costs. Monitor usage in your provider dashboard.',
    'settings.ai.provider': 'AI Provider',
    'settings.ai.provider_desc':
      'Choose the AI backend. Gemini is the default; other providers require their own API key or a local endpoint.',
    'settings.ai.provider_label.gemini': 'Google Gemini',
    'settings.ai.provider_label.openai': 'OpenAI',
    'settings.ai.provider_label.anthropic': 'Anthropic',
    'settings.ai.provider_label.openrouter': 'OpenRouter',
    'settings.ai.provider_label.ollama': 'Local AI (Ollama)',
    'settings.ai.provider_label.heuristic': 'Heuristic (local)',
    'settings.ai.model': 'AI Model',
    'settings.ai.model_desc': 'Enter any model identifier supported by {provider}.',
    'settings.ai.models_loading': 'Loading the current models from {provider}…',
    'settings.ai.models_loaded':
      '{count} text models loaded from {provider}. Clear the field to see them all.',
    'settings.ai.models_failed':
      'The model list from {provider} could not be loaded. The built-in suggestions are shown.',
    'settings.ai.base_url': 'Base URL',
    'settings.ai.base_url_desc':
      'Optional. Use a proxy or an OpenAI-compatible endpoint. You must approve the destination origin before requests are sent.',
    'settings.ai.base_url_invalid': 'Invalid base URL: {reason}',
    'settings.ai.base_url_csp_blocked':
      'Origin {origin} is not permitted by the application CSP. Use a listed preset or self-host with a tailored CSP.',
    'settings.ai.base_url_approve': 'Approve sending API keys and research data to {origin}',
    'settings.ai.base_url_approved': 'Approved endpoint: {origin}',
    'settings.ai.nonai_available_desc':
      'Powered by the Non-AI Programmatic Research Engine — deterministic, works fully offline, and costs nothing.',
    'settings.ai.nonai_unavailable_desc':
      'The Non-AI Programmatic Research Engine is currently unavailable in this environment.',
    'settings.ai.ollama.health_title': 'Local AI (Ollama) health',
    'settings.ai.ollama.refresh': 'Refresh',
    'settings.ai.ollama.probing': 'Checking…',
    'settings.ai.ollama.privacy_note':
      'Local AI runs the model on your machine, but literature retrieval still uses the network (PubMed / Europe PMC) unless you are offline.',
    'settings.ai.ollama.status_ok': 'Connected to {origin} (Ollama {version}).',
    'settings.ai.ollama.last_checked': 'Last successful check: {time}',
    'settings.ai.ollama.discovery_checked': 'Model list probe: {time}',
    'settings.ai.ollama.models_label': 'Discovered models',
    'settings.ai.ollama.models_empty': 'No models installed. Pull a model in Ollama, then refresh.',
    'settings.ai.ollama.models_discovery_failed':
      'Connected, but model discovery failed. Refresh later — the selected model was not checked against the server list.',
    'settings.ai.ollama.models_placeholder': 'Select a discovered model…',
    'settings.ai.ollama.model_missing':
      'Model “{model}” was not found on the Ollama server. Pull it or pick a discovered model.',
    'settings.ai.ollama.model_small_warn':
      '“{model}” looks small for structured ranking/synthesis (prompt budget ≈ {budget} tokens). Prefer a larger local model when possible.',
    ...onboardingTranslations.en,
    'settings.ai.enable_tldr': 'Enable AI “TL;DR” Summaries',
    ...journalTranslations.en,
    'kb.analyze_journal': 'Analyze journal in Journal Hub',
    ...helpTranslations.en,
    ...chromeTranslations.en,
    ...modalTranslations.en,
    ...commandPaletteTranslations.en,
    ...inputFormTranslations.en,
    ...researchViewTranslations.en,
    ...reportTranslations.en,
    ...settingsTranslations.en,
    ...debuggerTranslations.en,
    ...authorTranslations.en,
    ...collectionTranslations.en,
    ...kbChromeTranslations.en,
    ...dashboardTranslations.en,
    ...orchestratorTranslations.en,
    ...openRouterTranslations.en,
    'errors.code.noApiKey': 'Please configure your API key in Settings.',
    'errors.code.quota': 'AI provider quota exhausted. Try again later or check your usage.',
    'errors.code.rateLimit': 'AI provider rate limit reached. Wait briefly and try again.',
    'errors.code.parseFailure':
      'The AI response could not be processed. Please restart the research run.',
    'errors.code.providerUnavailable':
      'The AI service is temporarily unavailable. Please try again later.',
    'errors.code.providerAuth':
      'AI provider authentication failed. Check your API key in Settings.',
    'errors.code.modelUnavailable':
      'This AI model is not available. Check the model and, if you set one, the endpoint address in Settings.',
    'errors.code.noMatchingProvider':
      'No provider of this model fits your settings: no data collection, the price limit and JSON output. Choose another model in Settings. The app does not switch by itself.',
    'errors.code.dailyLimit':
      "The provider's daily limit for this model is reached. Try again tomorrow or choose another model in Settings.",
    'errors.code.providerRefused':
      'The provider refused this request because of its content rules.',
    'errors.code.answerCutOff':
      'The answer of the model ended at its length limit, so it is incomplete. Try fewer articles or another model.',
    'errors.code.answerInterrupted':
      'The answer broke off before it was finished, so it is incomplete. Please try again.',
    'errors.code.answerSilent':
      'The model has sent nothing for too long, so the app stopped waiting. Try again or choose another model in Settings.',
    'errors.code.answerEmpty':
      'The model returned an empty answer. Choose another model in Settings.',
    'errors.code.providerPaused':
      'OpenRouter is paused for five minutes after repeated limits. You can end the pause in Settings.',
    'errors.code.runCostLimit':
      'The next step would exceed your cost limit for one run, so the run stopped. You can change the limit in Settings.',
    'errors.code.runPriceUnknown':
      'The price of this model is unknown right now, so your cost limit of 0 cannot be kept. Nothing was sent. Choose a free model or change the limit in Settings.',
    'errors.code.ncbiRateLimit':
      'PubMed/NCBI rate limit. Optionally add an NCBI API key in Settings.',
    'errors.code.ncbiNetwork': 'PubMed is temporarily unavailable. Please try again.',
    'errors.code.arxivNetwork': 'arXiv is temporarily unavailable. Please try again.',
    'errors.code.streamAborted': 'Research cancelled.',
    'errors.code.circuitOpen':
      'External service temporarily blocked (circuit breaker). Try again later.',
    'errors.code.storage': 'Local storage error. Check browser storage and try again.',
    'errors.code.exportTooLarge':
      'Export is too large (maximum 8 MiB). Narrow the selection and try again.',
    'errors.code.unknown': 'An unexpected error occurred.',
    'common.cancel': 'Cancel',
    'common.close': 'Close',
    'common.loading': 'Loading…',
    'a11y.skip_to_content': 'Skip to main content',
    'settings.discardUnsaved.title': 'Discard Unsaved Changes?',
    'settings.discardUnsaved.message':
      'You have unsaved changes in Settings. Are you sure you want to discard them and navigate away?',
    'settings.discardUnsaved.confirm': 'Yes, Discard Changes',
    'kb.export.confirmTitle': 'Export {count} Articles',
    'kb.export.confirmMessage':
      'Are you sure you want to export citations for the {count} selected articles as a {format} file?',
    'kb.export.confirm': 'Yes, Export',
    'kb.export.exporting': 'Exporting…',
    'kb.export.noneSelected': 'No articles selected for export.',
    'kb.export.success': 'Exported {count} articles as {format}.',
    'kb.export.pdfTitle': 'Knowledge Base Selection',
    'kb.export.failed': 'Export failed: {error}',
    'kb.export.confirmExportTitle': 'Confirm Export',
    'kb.export.reportMessage':
      'You are about to export this report ({count} articles) as a {format} file. Continue?',
    'kb.export.insightsMessage':
      'You are about to export the {count} AI-generated insights as a CSV file. Continue?',
    'orchestrator.emptyStream': 'Research completed without article data. Please try again.',
    'settings.apiKeyVaultReset.message':
      'Your saved API keys were reset during a security upgrade and need to be re-entered.',
  },
  de: {
    'app.name': 'AI Research Orchestrator',
    'nav.home': 'Startseite',
    'nav.research': 'Schnellrecherche',
    'nav.orchestrator': 'Literaturrecherche',
    'nav.authors': 'Autoren-Hub',
    'nav.journals': 'Journal-Hub',
    'nav.knowledgeBase': 'Wissensdatenbank',
    'nav.dashboard': 'Dashboard',
    'nav.history': 'Verlauf',
    'nav.settings': 'Einstellungen',
    'nav.help': 'Hilfe',
    'nav.search_placeholder': 'Suchen...',
    'nav.quick_add': 'Schnell-Hinzufügen',
    ...journeyTranslations.de,
    'settings.title': 'Einstellungen',
    'settings.subtitle': 'Passen Sie Ihre Forschungsumgebung an.',
    'settings.general': 'Allgemein',
    'settings.ai': 'KI-Konfiguration',
    'settings.appearance': 'Erscheinungsbild',
    'settings.appearance.density': 'UI-Dichte',
    'settings.language': 'Sprache',
    'settings.language.desc': 'Wählen Sie die Sprache für die Benutzeroberfläche.',
    'settings.theme': 'Design',

    'settings.theme.light': 'Hell',
    'settings.theme.dark': 'Dunkel',
    'settings.theme.matrix': 'Matrix',
    'settings.theme.light_aria': 'Zum hellen Design wechseln',
    'settings.theme.dark_aria': 'Zum dunklen Design wechseln',
    'settings.theme.matrix_aria': 'Zum Matrix-Design wechseln',
    'settings.font.label': 'Anwendungsschrift',
    'settings.font.figtree': 'System Sans (Standard)',
    'settings.font.sora': 'System Display (UI)',
    'settings.font.editorial_serif': 'Editorial Serif (Lokal)',
    'settings.font.ibm_plex': 'System Sans (Legacy IBM Plex)',
    'settings.font.jetbrains': 'System Monospace',
    'settings.font.legacy_inter': 'System Sans (Legacy Inter)',
    'settings.autosave.on': 'Änderungen gelten sofort und werden auf diesem Gerät gespeichert.',
    'settings.autosave.held':
      'Einige Eingaben gelten noch nicht. Bitte vervollständigen, korrigieren oder verwerfen.',
    'settings.autosave.failed':
      'Speichern fehlgeschlagen. Änderungen gelten jetzt, gehen aber evtl. beim Neuladen verloren.',
    'settings.autosave.discard': 'Nicht übernommene Eingaben verwerfen',
    'settings.error.form_defaults':
      'Durchsuchen 10–200 und zusammenfassen 1–20 Artikel; nicht mehr zusammenfassen als durchsuchen.',
    'settings.error.model_required': 'Geben Sie einen Modellnamen ein.',
    'settings.error.endpoint_not_approved':
      'Genehmigen Sie den benutzerdefinierten API-Endpunkt, damit er verwendet wird.',
    // ── Themes ──
    'theme.cyber_dark': 'Cyber-Dunkel',
    'theme.neon_light': 'Neon-Hell',
    'theme.matrix_green': 'Matrix-Grün',
    'theme.switch_to': 'Design wechseln',
    // ── arXiv ──
    'arxiv.source': 'arXiv-Preprint',
    'arxiv.categories': 'Kategorien',
    'arxiv.pdf': 'PDF anzeigen',
    // ── Checkpoints / resume ──
    'checkpoint.resume.title': 'Unterbrochene Recherche',
    'checkpoint.resume.desc':
      'Ein früherer Lauf wurde vorzeitig beendet. Stellen Sie den Teilbericht wieder her oder starten Sie neu.',
    'checkpoint.restore': 'Teilbericht wiederherstellen',
    'checkpoint.rerun': 'Von vorne neu starten',
    'checkpoint.discard': 'Verwerfen',
    'checkpoint.reason.abort': 'abgebrochen',
    'checkpoint.reason.error': 'Fehler',
    'checkpoint.reason.manual': 'gespeichert',
    'checkpoint.articles': 'Artikel',
    'checkpoint.has_synthesis': 'mit Synthese',
    'checkpoint.restored':
      'Teilbericht wiederhergestellt. Neu starten, wenn Sie eine vollständige Synthese brauchen.',
    'checkpoint.discarded': 'Checkpoint verworfen.',
    // ── Cost estimator ──
    'settings.cost.title': 'Geschätzte Laufkosten',
    'settings.cost.desc':
      'Ungefährer API-Verbrauch des gewählten Anbieters/Modells für einen Literaturrecherche-Lauf mit Ihren Defaults. Keine Abrechnungsgarantie.',
    'settings.cost.estimate': 'Geschätzte USD',
    'settings.cost.provider': 'Anbieter',
    'settings.cost.tier': 'Preis je 1 Mio. Token (Input / Output)',
    'settings.cost.input_tokens': 'Geschätzte Input-Token',
    'settings.cost.output_tokens': 'Geschätzte Output-Token',
    'settings.cost.based_on': 'Basierend auf',
    'settings.cost.scan': 'zu scannenden Artikeln',
    'settings.cost.top_n': 'zur Synthese',
    'settings.cost.unknown_pricing': 'Unbekannt',
    'settings.cost.unknown_pricing_hint':
      'Der Preis für dieses Modell oder diesen Endpunkt ist nicht bekannt, deshalb werden nur die Token geschätzt.',
    'settings.cost.warn':
      'Diese Konfiguration kann die Soft-Warnschwelle für Pre-Flight-Kosten (~0,05 $) überschreiten.',
    'settings.cost.disclaimer':
      'Die Schätzung nutzt die Listenpreise der Anbieter und typische Antwortlängen. Anbieter berechnen auch das Nachdenken eines Modells, das hier nicht enthalten ist.',
    'orchestrator.cost_preflight':
      'Geschätzter {provider}-Verbrauch ~$ {usd} ({model}). Ungefähre Pre-Flight-Schätzung — keine Abrechnung.',
    'charts.citations': 'Zitationen',
    'charts.publications': 'Publikationen',
    'charts.no_citation_timeline': 'Keine Zitations-Zeitreihe verfügbar.',
    'charts.no_topic_data': 'Keine Themendaten verfügbar.',
    'charts.no_publication_years': 'Keine Erscheinungsjahre verfügbar.',
    'offline.banner':
      'Sie sind offline. Die Wissensdatenbank und Heuristik-Werkzeuge auf bereits abgerufenen Berichten bleiben nutzbar. Neue PubMed-/Europe-PMC-Abfragen und Live-Anbieter brauchen ein Netzwerk.',
    'sw.update.available': 'Eine neue Version dieser App ist verfügbar.',
    'sw.update.reload': 'Neu laden',
    'sw.registration.failed':
      'Offline-Unterstützung konnte für diese Sitzung nicht aktiviert werden (Grund: {reason}). Live-Funktionen sind nicht betroffen.',
    'sw.registration.dismiss': 'Verwerfen',
    'inference.tooltip.live': 'Live-{provider}-Inferenz — API-Schlüssel vorhanden und online.',
    'inference.tooltip.force':
      'Heuristik-Modus in den Einstellungen erzwungen — nur lokale Algorithmen.',
    'inference.tooltip.offline':
      'Heuristik-Modus — offline; lokale Algorithmen halten Funktionen verfügbar.',
    'inference.tooltip.no_key':
      'Heuristik-Modus — kein API-Schlüssel für den gewählten Anbieter; lokale Algorithmen liefern volle Funktionalität.',
    'inference.demo.banner':
      'Demo-Daten · Heuristik-Modus — Beispielberichte füllen die Wissensdatenbank beim ersten Start.',
    'inference.demo.dismiss': 'Demo-Daten löschen',
    'settings.cost.heuristic_zero': '0 $ · Heuristik-Modus',
    'settings.inference.title': 'Inferenzmodus',
    'settings.inference.force': 'Heuristik-Modus erzwingen',
    'settings.inference.current': 'Aktueller Inferenzmodus',
    'settings.inference.forced_preview': 'Heuristik · Erzwungen (Vorschau)',
    'settings.inference.derived':
      'Abgeleitet aus API-Schlüssel + Netzwerk (Live, wenn beides verfügbar)',
    'settings.inference.force_desc':
      'Alle KI-Funktionen mit lokalen, deterministischen Algorithmen — privat, kostenlos und offline-fähig für bereits abgerufene Daten. Ein Live-Anbieter bleibt der High-Fidelity-Pfad, wenn Schlüssel und Netzwerk verfügbar sind und dieser Schalter aus ist.',
    'inference.badge.live': 'Live · {provider}',
    'inference.badge.force': 'Heuristik · Erzwungen',
    'inference.badge.offline': 'Heuristik · Offline',
    'inference.badge.no_key': 'Heuristik · Kein API-Schlüssel',
    'inference.badge.heuristic': 'Heuristik-Modus',
    'apikey.required': 'Bitte geben Sie einen API-Schlüssel ein.',
    'apikey.invalid':
      'Ungültiges API-Schlüssel-Format. Bitte prüfen Sie das Format für Ihren Anbieter.',
    'apikey.saved': 'API-Schlüssel sicher in diesem Browser gespeichert.',
    'apikey.save_failed': 'Der API-Schlüssel konnte nicht gespeichert werden.',
    'apikey.removed': 'API-Schlüssel entfernt.',
    'apikey.remove_failed': 'Der API-Schlüssel konnte nicht entfernt werden.',
    'apikey.get_failed': 'Der API-Schlüssel konnte nicht abgerufen werden.',
    'apikey.security.title': 'Sicherheitshinweis',
    'apikey.security.text_start': 'Ihr API-Schlüssel ist',
    'apikey.security.encrypted': 'verschlüsselt',
    'apikey.security.text_end':
      'und wird nur in diesem Browser gespeichert. Er wird niemals an unsere Server gesendet. Anfragen gehen direkt von Ihrem Browser an den KI-Anbieter.',
    'apikey.security.recommendation_label': 'Empfehlung:',
    'apikey.security.recommendation_text': 'Schränken Sie den Schlüssel in der',
    'apikey.security.console_link': 'Anbieter-Console',
    'apikey.security.recommendation_end': 'zusätzlich ein.',
    'apikey.status.configured': '{provider} API-Schlüssel konfiguriert',
    'apikey.status.ready': 'Ihr Schlüssel ist sicher gespeichert und bereit für KI-Funktionen.',
    'apikey.status.not_configured': 'Kein {provider} API-Schlüssel konfiguriert',
    'apikey.status.prompt_start': 'Geben Sie Ihren',
    'apikey.status.prompt_link': '{provider} API-Schlüssel',
    'apikey.status.prompt_end': 'ein, um KI-Recherchefunktionen zu aktivieren.',
    'apikey.reveal': 'Anzeigen',
    'apikey.label.update': '{provider} API-Schlüssel aktualisieren',
    'apikey.label.enter': '{provider} API-Schlüssel eingeben',
    'apikey.show': 'Schlüssel anzeigen',
    'apikey.hide': 'Schlüssel verbergen',
    'apikey.saving': 'Speichern...',
    'apikey.save': 'Speichern',
    'apikey.remove': 'Entfernen',
    'apikey.ncbi.label': 'Optionaler NCBI-API-Schlüssel',
    'apikey.ncbi.desc':
      'Verbessert PubMed/NCBI-Ratenlimits. Wird verschlüsselt im selben Browser-Tresor wie der API-Schlüssel gespeichert, niemals in den allgemeinen App-Einstellungen. Schlüssel erhältlich unter',
    'apikey.ncbi.account_link': 'NCBI-Konto',
    'apikey.ncbi.configured': 'NCBI-API-Schlüssel konfiguriert.',
    'apikey.ncbi.not_configured': 'Kein NCBI-API-Schlüssel konfiguriert.',
    'apikey.ncbi.placeholder': 'NCBI-API-Schlüssel (optional)',
    'apikey.ncbi.show': 'NCBI-Schlüssel anzeigen',
    'apikey.ncbi.hide': 'NCBI-Schlüssel verbergen',
    'apikey.ncbi.save': 'NCBI-Schlüssel speichern',
    'apikey.ncbi.saved': 'NCBI-API-Schlüssel sicher in diesem Browser gespeichert.',
    'apikey.ncbi.removed': 'NCBI-API-Schlüssel entfernt.',
    'apikey.ncbi.save_failed': 'Der NCBI-API-Schlüssel konnte nicht gespeichert werden.',
    'apikey.ncbi.remove_failed': 'Der NCBI-API-Schlüssel konnte nicht entfernt werden.',
    'apikey.instructions.title': 'So erhalten Sie einen API-Schlüssel:',
    'apikey.instructions.step1': 'Öffnen Sie',
    'apikey.instructions.step1_link': 'die Anbieter-Console',
    'apikey.instructions.step2': 'Melden Sie sich mit Ihrem Konto an',
    'apikey.instructions.step3': 'Erstellen oder rufen Sie Ihren API-Schlüssel ab',
    'apikey.instructions.step4': 'Fügen Sie den Schlüssel hier ein und speichern Sie',
    'apikey.instructions.cost_note':
      'API-Nutzung kann Kosten verursachen. Überwachen Sie die Nutzung in der Anbieter-Übersicht.',
    'apikey.provider.no_key_required': 'Kein API-Key erforderlich.',
    'apikey.provider.heuristic_desc':
      'Alle KI-Funktionen laufen lokal mit deterministischen Heuristiken.',
    'apikey.provider.local_desc': 'Läuft gegen Ihren lokalen oder selbst gehosteten Endpunkt.',
    'apikey.status.provider_configured': '{provider}-API-Key konfiguriert',
    'apikey.status.provider_not_configured': 'Kein {provider}-API-Key konfiguriert',
    'apikey.status.provider_prompt_start': 'Geben Sie Ihren',
    'apikey.status.provider_prompt_end': 'ein, um KI-Forschungsfunktionen zu aktivieren.',
    'apikey.label.provider_update': '{provider}-API-Key aktualisieren',
    'apikey.label.provider_enter': '{provider}-API-Key eingeben',
    'apikey.instructions.provider_title': 'So erhalten Sie einen {provider}-API-Key:',
    'apikey.instructions.provider_cost_note':
      'Die Nutzung der {provider}-API kann Kosten verursachen. Überwachen Sie die Nutzung im Dashboard Ihres Anbieters.',
    'settings.ai.provider': 'KI-Anbieter',
    'settings.ai.provider_desc':
      'Wählen Sie das KI-Backend. Gemini ist der Standard; andere Anbieter erfordern einen eigenen API-Key oder einen lokalen Endpunkt.',
    'settings.ai.provider_label.gemini': 'Google Gemini',
    'settings.ai.provider_label.openai': 'OpenAI',
    'settings.ai.provider_label.anthropic': 'Anthropic',
    'settings.ai.provider_label.openrouter': 'OpenRouter',
    'settings.ai.provider_label.ollama': 'Lokale KI (Ollama)',
    'settings.ai.provider_label.heuristic': 'Heuristik (lokal)',
    'settings.ai.model': 'KI-Modell',
    'settings.ai.model_desc':
      'Geben Sie eine beliebige Modellkennung ein, die {provider} unterstützt.',
    'settings.ai.models_loading': 'Aktuelle Modelle von {provider} werden geladen …',
    'settings.ai.models_loaded':
      '{count} Textmodelle von {provider} geladen. Leeren Sie das Feld, um alle zu sehen.',
    'settings.ai.models_failed':
      'Die Modellliste von {provider} konnte nicht geladen werden. Angezeigt werden die festen Vorschläge.',
    'settings.ai.base_url': 'Basis-URL',
    'settings.ai.base_url_desc':
      'Optional. Nutzen Sie einen Proxy oder einen OpenAI-kompatiblen Endpunkt. Sie müssen den Ziel-Origin genehmigen, bevor Anfragen gesendet werden.',
    'settings.ai.base_url_invalid': 'Ungültige Basis-URL: {reason}',
    'settings.ai.base_url_csp_blocked':
      'Origin {origin} ist durch die Anwendungs-CSP nicht erlaubt. Verwenden Sie ein gelistetes Preset oder hosten Sie selbst mit angepasster CSP.',
    'settings.ai.base_url_approve':
      'Senden von API-Schlüsseln und Forschungsdaten an {origin} genehmigen',
    'settings.ai.base_url_approved': 'Genehmigter Endpunkt: {origin}',
    'settings.ai.nonai_available_desc':
      'Angetrieben von der Non-AI Programmatic Research Engine — deterministisch, funktioniert vollständig offline und kostenlos.',
    'settings.ai.nonai_unavailable_desc':
      'Die Non-AI Programmatic Research Engine ist in dieser Umgebung derzeit nicht verfügbar.',
    'settings.ai.ollama.health_title': 'Local AI (Ollama) Status',
    'settings.ai.ollama.refresh': 'Aktualisieren',
    'settings.ai.ollama.probing': 'Prüfe…',
    'settings.ai.ollama.privacy_note':
      'Local AI führt das Modell lokal aus, aber die Literaturabfrage nutzt weiterhin das Netzwerk (PubMed / Europe PMC), sofern Sie nicht offline sind.',
    'settings.ai.ollama.status_ok': 'Verbunden mit {origin} (Ollama {version}).',
    'settings.ai.ollama.last_checked': 'Letzte erfolgreiche Prüfung: {time}',
    'settings.ai.ollama.discovery_checked': 'Modelllisten-Abfrage: {time}',
    'settings.ai.ollama.models_label': 'Gefundene Modelle',
    'settings.ai.ollama.models_empty':
      'Keine Modelle installiert. Laden Sie ein Modell in Ollama und aktualisieren Sie.',
    'settings.ai.ollama.models_discovery_failed':
      'Verbunden, aber die Modellliste konnte nicht geladen werden. Später aktualisieren — das ausgewählte Modell wurde nicht gegen die Serverliste geprüft.',
    'settings.ai.ollama.models_placeholder': 'Gefundenes Modell wählen…',
    'settings.ai.ollama.model_missing':
      'Modell „{model}“ wurde auf dem Ollama-Server nicht gefunden. Laden Sie es oder wählen Sie ein gefundenes Modell.',
    'settings.ai.ollama.model_small_warn':
      '„{model}“ wirkt klein für strukturiertes Ranking/Synthese (Prompt-Budget ≈ {budget} Tokens). Bevorzugen Sie nach Möglichkeit ein größeres lokales Modell.',
    ...onboardingTranslations.de,
    'settings.ai.enable_tldr': 'KI-„TL;DR“-Zusammenfassungen aktivieren',
    ...journalTranslations.de,
    'kb.analyze_journal': 'Journal im Journal-Hub analysieren',
    ...helpTranslations.de,
    ...chromeTranslations.de,
    ...modalTranslations.de,
    ...commandPaletteTranslations.de,
    ...inputFormTranslations.de,
    ...researchViewTranslations.de,
    ...reportTranslations.de,
    ...settingsTranslations.de,
    ...debuggerTranslations.de,
    ...authorTranslations.de,
    ...collectionTranslations.de,
    ...kbChromeTranslations.de,
    ...dashboardTranslations.de,
    ...orchestratorTranslations.de,
    ...openRouterTranslations.de,
    'errors.code.noApiKey': 'Bitte konfigurieren Sie Ihren API-Schlüssel in den Einstellungen.',
    'errors.code.quota':
      'KI-Anbieter-Kontingent erschöpft. Versuchen Sie es später erneut oder überprüfen Sie Ihre Nutzung.',
    'errors.code.rateLimit':
      'KI-Anbieter-Ratenlimit erreicht. Bitte kurz warten und erneut versuchen.',
    'errors.code.parseFailure':
      'Die KI-Antwort konnte nicht verarbeitet werden. Bitte starten Sie den Recherchelauf neu.',
    'errors.code.providerUnavailable':
      'Der KI-Dienst ist vorübergehend nicht verfügbar. Bitte versuchen Sie es später erneut.',
    'errors.code.providerAuth':
      'KI-Anbieter-Authentifizierung fehlgeschlagen. Überprüfen Sie Ihren API-Schlüssel in den Einstellungen.',
    'errors.code.modelUnavailable':
      'Dieses KI-Modell ist nicht verfügbar. Prüfen Sie in den Einstellungen das Modell und, falls angegeben, die Adresse des Endpunkts.',
    'errors.code.noMatchingProvider':
      'Kein Anbieter dieses Modells passt zu Ihren Einstellungen: keine Datensammlung, Preisgrenze und JSON-Ausgabe. Wählen Sie in den Einstellungen ein anderes Modell. Die App wechselt nicht von selbst.',
    'errors.code.dailyLimit':
      'Das Tageslimit des Anbieters für dieses Modell ist erreicht. Versuchen Sie es morgen erneut oder wählen Sie in den Einstellungen ein anderes Modell.',
    'errors.code.providerRefused':
      'Der Anbieter hat diese Anfrage wegen seiner Inhaltsregeln abgelehnt.',
    'errors.code.answerCutOff':
      'Die Antwort des Modells endete an ihrer Längengrenze und ist deshalb unvollständig. Versuchen Sie es mit weniger Artikeln oder einem anderen Modell.',
    'errors.code.answerInterrupted':
      'Die Antwort brach ab, bevor sie fertig war, und ist deshalb unvollständig. Bitte versuchen Sie es erneut.',
    'errors.code.answerSilent':
      'Das Modell hat zu lange nichts gesendet, deshalb wartet die App nicht weiter. Versuchen Sie es erneut oder wählen Sie in den Einstellungen ein anderes Modell.',
    'errors.code.answerEmpty':
      'Das Modell hat eine leere Antwort geschickt. Wählen Sie in den Einstellungen ein anderes Modell.',
    'errors.code.providerPaused':
      'OpenRouter pausiert nach wiederholten Limits für fünf Minuten. Sie können die Pause in den Einstellungen beenden.',
    'errors.code.runCostLimit':
      'Der nächste Schritt würde Ihr Kostenlimit pro Lauf überschreiten, deshalb wurde der Lauf beendet. Sie können das Limit in den Einstellungen ändern.',
    'errors.code.runPriceUnknown':
      'Der Preis dieses Modells ist gerade nicht bekannt, Ihr Kostenlimit von 0 lässt sich also nicht einhalten. Es wurde nichts gesendet. Wählen Sie ein kostenloses Modell oder ändern Sie das Limit in den Einstellungen.',
    'errors.code.ncbiRateLimit':
      'PubMed/NCBI-Ratenlimit. Optional einen NCBI-API-Schlüssel in den Einstellungen hinzufügen.',
    'errors.code.ncbiNetwork':
      'PubMed ist vorübergehend nicht verfügbar. Bitte versuchen Sie es erneut.',
    'errors.code.arxivNetwork':
      'arXiv ist vorübergehend nicht verfügbar. Bitte versuchen Sie es erneut.',
    'errors.code.streamAborted': 'Recherche abgebrochen.',
    'errors.code.circuitOpen':
      'Externer Dienst vorübergehend blockiert (Circuit Breaker). Später erneut versuchen.',
    'errors.code.storage':
      'Lokaler Speicherfehler. Überprüfen Sie den Browser-Speicher und versuchen Sie es erneut.',
    'errors.code.exportTooLarge':
      'Export ist zu groß (maximal 8 MiB). Auswahl eingrenzen und erneut versuchen.',
    'errors.code.unknown': 'Ein unerwarteter Fehler ist aufgetreten.',
    'common.cancel': 'Abbrechen',
    'common.close': 'Schließen',
    'common.loading': 'Laden…',
    'a11y.skip_to_content': 'Zum Hauptinhalt springen',
    'settings.discardUnsaved.title': 'Ungespeicherte Änderungen verwerfen?',
    'settings.discardUnsaved.message':
      'Sie haben ungespeicherte Änderungen in den Einstellungen. Möchten Sie diese wirklich verwerfen und die Seite verlassen?',
    'settings.discardUnsaved.confirm': 'Ja, Änderungen verwerfen',
    'kb.export.confirmTitle': '{count} Artikel exportieren',
    'kb.export.confirmMessage':
      'Möchten Sie die Zitationen für die {count} ausgewählten Artikel wirklich als {format}-Datei exportieren?',
    'kb.export.confirm': 'Ja, exportieren',
    'kb.export.exporting': 'Exportiere…',
    'kb.export.noneSelected': 'Keine Artikel für den Export ausgewählt.',
    'kb.export.success': '{count} Artikel als {format} exportiert.',
    'kb.export.pdfTitle': 'Wissensdatenbank-Auswahl',
    'kb.export.failed': 'Export fehlgeschlagen: {error}',
    'kb.export.confirmExportTitle': 'Export bestätigen',
    'kb.export.reportMessage':
      'Sie sind dabei, diesen Bericht ({count} Artikel) als {format}-Datei zu exportieren. Fortfahren?',
    'kb.export.insightsMessage':
      'Sie sind dabei, die {count} KI-generierten Insights als CSV-Datei zu exportieren. Fortfahren?',
    'orchestrator.emptyStream':
      'Die Recherche wurde ohne Artikeldaten abgeschlossen. Bitte versuchen Sie es erneut.',
    'settings.apiKeyVaultReset.message':
      'Ihre gespeicherten API-Schlüssel wurden im Rahmen eines Sicherheitsupdates zurückgesetzt und müssen erneut eingegeben werden.',
  },
};

export type TranslationKey = keyof (typeof translations)['en'];
